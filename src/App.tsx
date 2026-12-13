import { useCallback, useRef, useState } from "react";
import Home from "./screens/Home";
import Guide from "./screens/Guide";
import Processing from "./screens/Processing";
import Replay from "./screens/Replay";
import type { PoseTrack } from "./pose/types";

type Route = "home" | "guide" | "processing" | "replay";

export default function App() {
  const [route, setRoute] = useState<Route>("home");
  const [video, setVideo] = useState<File | null>(null);
  const [track, setTrack] = useState<PoseTrack | null>(null);
  const recordInput = useRef<HTMLInputElement>(null);
  const importInput = useRef<HTMLInputElement>(null);

  const onFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setVideo(f);
    setTrack(null);
    setRoute("processing");
  }, []);

  const record = () => recordInput.current?.click();
  const pick = () => importInput.current?.click();

  return (
    <div className="mx-auto min-h-full max-w-md">
      {/* On iPhone, `capture` opens the camera directly; without it you get the library. */}
      <input ref={recordInput} type="file" accept="video/*" capture="environment" hidden onChange={onFile} />
      <input ref={importInput} type="file" accept="video/*" hidden onChange={onFile} />

      {route === "home" && <Home onRecord={() => setRoute("guide")} onImport={pick} />}
      {route === "guide" && <Guide onBack={() => setRoute("home")} onRecord={record} onImport={pick} />}
      {route === "processing" && video && (
        <Processing
          file={video}
          onDone={(t) => { setTrack(t); setRoute("replay"); }}
          onCancel={() => setRoute("home")}
        />
      )}
      {route === "replay" && video && track && (
        <Replay file={video} track={track} onBack={() => setRoute("home")} />
      )}
    </div>
  );
}
