/**
 * Elemental Hand Control — Hand Tracker
 * Two-hand detection with mirroring + monotonic timestamp fix.
 */

const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const WASM_URL  = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';

let detector = null;
let lastTs   = -1;

export async function init(vision) {
  const FilesetResolver = vision.FilesetResolver || vision.default?.FilesetResolver;
  const HandLandmarker  = vision.HandLandmarker  || vision.default?.HandLandmarker;
  if (!FilesetResolver || !HandLandmarker)
    throw new Error('MediaPipe: FilesetResolver/HandLandmarker not found in module');

  const fs = await FilesetResolver.forVisionTasks(WASM_URL);
  detector = await HandLandmarker.createFromOptions(fs, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate: 'GPU' },
    runningMode: 'VIDEO',
    numHands: 2,
    minHandDetectionConfidence: 0.5,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence:     0.5,
  });
}

/**
 * Returns { left: hand|null, right: hand|null }
 * Handedness is corrected for CSS mirror-flip.
 */
export function detect(video, timestamp) {
  if (!detector || !video || video.readyState < 2)
    return { left: null, right: null };

  // Ensure strictly increasing integer timestamp
  let ts = Math.round(timestamp);
  if (ts <= lastTs) ts = lastTs + 1;
  lastTs = ts;

  try {
    const r = detector.detectForVideo(video, ts);
    const result = { left: null, right: null };

    if (!r.landmarks?.length) return result;

    for (let i = 0; i < r.landmarks.length; i++) {
      // MediaPipe "Left" from camera = user's Right hand (mirrored display)
      const raw = r.handednesses[i]?.[0]?.categoryName || 'Unknown';
      const side = raw === 'Left' ? 'right' : 'left';  // flip for mirror
      result[side] = { landmarks: r.landmarks[i] };
    }

    return result;
  } catch (e) {
    console.warn('[HandTracker] detect error:', e.message);
    return { left: null, right: null };
  }
}
