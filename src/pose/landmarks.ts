// MediaPipe Pose Landmarker indices (33-point BlazePose topology).
export const L = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftHip: 23,
  rightHip: 24,
  leftKnee: 25,
  rightKnee: 26,
  leftAnkle: 27,
  rightAnkle: 28,
  leftHeel: 29,
  rightHeel: 30,
  leftFootIndex: 31,
  rightFootIndex: 32,
} as const;

export type Side = "left" | "right";

/** Landmarks for one leg, keyed by side. */
export const LEG = {
  left: { hip: L.leftHip, knee: L.leftKnee, ankle: L.leftAnkle, heel: L.leftHeel, toe: L.leftFootIndex },
  right: { hip: L.rightHip, knee: L.rightKnee, ankle: L.rightAnkle, heel: L.rightHeel, toe: L.rightFootIndex },
} as const;

/** Lower-body skeleton drawn in the replay. Upper body is drawn faintly. */
export const LOWER_BODY_EDGES: [number, number][] = [
  [L.leftHip, L.rightHip],
  [L.leftHip, L.leftKnee],
  [L.leftKnee, L.leftAnkle],
  [L.leftAnkle, L.leftHeel],
  [L.leftHeel, L.leftFootIndex],
  [L.leftAnkle, L.leftFootIndex],
  [L.rightHip, L.rightKnee],
  [L.rightKnee, L.rightAnkle],
  [L.rightAnkle, L.rightHeel],
  [L.rightHeel, L.rightFootIndex],
  [L.rightAnkle, L.rightFootIndex],
];

export const UPPER_BODY_EDGES: [number, number][] = [
  [L.leftShoulder, L.rightShoulder],
  [L.leftShoulder, L.leftHip],
  [L.rightShoulder, L.rightHip],
];

export const LEFT_LEG_POINTS: number[] = Object.values(LEG.left);
export const RIGHT_LEG_POINTS: number[] = Object.values(LEG.right);
