export interface Point {
  x: number; // normalized 0..1 across the frame width
  y: number; // normalized 0..1 down the frame height
  z: number;
  visibility: number;
}

export interface PoseFrame {
  /** Seconds from the start of the clip. */
  t: number;
  /** Landmarks of the main person, or null if nobody was found. */
  landmarks: Point[] | null;
  /** How many people the model saw in this frame. */
  peopleCount: number;
  /** Mean luma of the frame, 0..1 (used by the quality gate). */
  brightness: number;
}

export interface PoseTrack {
  frames: PoseFrame[];
  width: number;
  height: number;
  duration: number;
  fps: number;
}
