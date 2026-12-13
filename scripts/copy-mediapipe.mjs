// Copies MediaPipe's WASM runtime into public/ so the app works offline
// and never depends on a third-party CDN at runtime.
import { cpSync, existsSync, mkdirSync } from "node:fs";
const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dest = "public/mediapipe/wasm";
if (existsSync(src)) {
  mkdirSync(dest, { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.log("Copied MediaPipe WASM to", dest);
}
