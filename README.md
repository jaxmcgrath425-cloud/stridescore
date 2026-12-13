# StrideScore

A phone-first web app that scores walking from a rear-view video, using a personal movement scale **inspired by GOATA principles**. It is an independent project, not affiliated with or endorsed by GOATA, and uses no GOATA logos or marks.

All pose tracking runs on the device in the browser. Raw video is never uploaded.

## Status

| Step | State |
| --- | --- |
| Project setup, design system, PWA shell | done |
| Home, filming guide, record or import | done |
| On-device pose tracking + landmark overlay replay | done |
| Smoothing, step detection, measurements, ratings, results screen | done |
| Quality gate | next |
| Results, score card, routines, history | planned |
| Claude feedback proxy | planned |
| Evaluation tool | planned |

## Setup

Requires Node 20+.

```bash
npm install        # also copies MediaPipe's WASM runtime into public/mediapipe/wasm
npm run dev        # http://localhost:5173 (also on your LAN for phone testing)
npm test           # unit tests
npm run build      # production build in dist/
```

Camera recording on iPhone needs HTTPS, so test on a phone through a deployed preview (for example Vercel) rather than a LAN address.

## How it works

`video -> frames -> body points -> smoothing -> per-frame measurements -> per-step ratings -> overall result`

- **Pose model:** MediaPipe Pose Landmarker (`@mediapipe/tasks-vision`), full model, in `public/models/`. It gives 33 landmarks including each **heel** (29, 30) and **toe tip** (31, 32), which the checkpoints need. Apple Vision was ruled out: it only exposes the ankle and doesn't run in a browser.
- **Frame sampling:** `src/pose/processVideo.ts` seeks through the clip at `pose.sample_fps`, so every sampled frame is processed no matter how fast the device is.
- **Main person:** when several people are detected, the largest one is tracked and the frame is counted for the quality gate.

## Analysis

Code lives in `src/analysis/` and is plain functions, unit-tested with a synthetic walker (`synthetic.ts`).

1. **Smoothing** (`smooth.ts`): points below `min_landmark_visibility` are dropped, gaps up to `max_gap_fill_s` are filled, then a centered moving average of `smoothing_window_s` is applied. Coordinates are converted to pixels.
2. **Steps** (`steps.ts`): each foot's speed is measured in hip-widths per second. A planted foot is nearly still on a static camera, so stance = frames slower than `stance_speed_fraction` x that foot's fast (90th percentile) speed, lasting at least `min_stance_s`. The last stance frame is toe-off. Mid-stance is the `mid_stance_fraction` slice of the stance.
3. **Measurements** (`measures.ts`): one value per step per checkpoint. "Outward" is worked out from the hips, so mirrored videos give the same answers.
4. **Ratings** (`rate.ts`): every step is rated from `scoring.json`, then combined per leg (`aggregation.per_leg`: `majority` or `worst`) and across legs (`aggregation.combine_legs`).
5. **Overall** (`overall.ts`): from `overall_verdict.rule`. Supported shape:

```json
{ "type": "points", "points": { "good": 2, "partial": 1, "bad": 0 },
  "verdicts": [ { "min_score": 80, "label": "..." }, { "min_score": 0, "label": "..." } ] }
```

Score = points earned / points possible across enabled checkpoints, 0 to 100. These numbers are an example of the shape only.

## Configuration

All numbers live in JSON. Nothing is hard-coded.

### `src/config/scoring.json`

Checkpoint thresholds. `null` means you haven't supplied a value yet, and the Debug view shows "not configured".

| Checkpoint | Measurement | Unit |
| --- | --- | --- |
| `heel_flick` | Sideways heel travel relative to the toe point in the frames before toe-off, normalized by hip width. Positive = heel moves outward. | % hip width |
| `ankle_support` | Rear-view tilt of the heel line (ankle to heel) away from the shin line (knee to ankle) at mid-stance. 0 = stacked (neutral, GOATA). Negative = rolling in (pronation), positive = rolling out (supination); both are WOATA. | degrees |
| `knee_direction` (beta, `enabled: false`) | Rear-view proxy for knee pointing: knee's sideways offset from the line above the toe point at mid-stance, normalized by hip width. Positive = knee inside the toe line (points in). | % hip width |
| `bow` (beta, `enabled: false`) | Knee's sideways offset outside the straight hip-to-ankle line at mid-stance, normalized by leg length. Positive = bowed. | % leg length |

Rating directions:

- `higher_is_better`: value >= `good` is good, value >= `partial` is partial, anything else is bad.
- `closest_to_target`: the distance from `target` is compared instead. Distance <= `good` is good, distance <= `partial` is partial, anything else is bad. Used for ankle support, where rolling in or out are both off neutral. `overall_verdict.rule` is yours to define.

### `src/config/app.json`

- `app`: name, tagline and disclaimer text.
- `pose`: model path, GPU/CPU delegate, confidences, `sample_fps`, `max_processing_width`, `num_poses` (2, so extra people can be detected), `max_clip_seconds` (only the first N seconds are analyzed, to keep phone processing short).
- `quality_gate`: **starter defaults**, to be tuned. `null` disables a check.
- `feedback`: Claude proxy URL and model name.

### `src/config/routines.json`

Placeholder routines per checkpoint (title, steps, duration, `demo_video`). Real content will be supplied and reviewed by a qualified professional.

## Known limitations

- 2D only: rear-view angles are affected by camera height and by the walker turning slightly.
- Heel and toe landmarks are the least precise points in the model, especially with dark shoes or poor light.
- Processing takes a while on phones because every sampled frame is analyzed. Only the first `max_clip_seconds` are used.
- iPhone Safari needs the analysis video element attached to the page and a muted play/pause before it will decode frames; `processVideo.ts` does both, and every wait has a time limit so a failure shows an error instead of hanging.
- Not medical advice. Stop if anything hurts, and see a professional for ongoing pain.
