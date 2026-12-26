// frameface.mjs — a frame's 16x16 RGB thumbnail (768 numbers) becomes a 12-byte luma signature and folds, through
// twelve-faces' primorial codec (Thomas Frumkin, Konomi architecture), into ONE ~98-bit integer: the frame's "face".
// The face is a compact, content-addressed fingerprint for the frame store and the recall index — far smaller than the
// thumbnail, and it unfolds back to the 12 bytes exactly (the codec's shield catches a flipped bit). PURE and total.
//   faceBytes(thumb)   → Uint8Array(12): twelve luma buckets of the 16x16 thumbnail
//   frameFace(thumb)   → { bytes, face (BigInt), shield } or null when the thumbnail is the wrong size
//   facesRoundTrip(thumb) → true when unfoldCode(face) gives faceBytes(thumb) back (the compression is lossless on the face)
import { foldCode, unfoldCode, shield } from '../vendor/twelve-faces/fold12.mjs';
import { DEDUP_THUMB } from './dedup.mjs';

const THUMB_LEN = DEDUP_THUMB * DEDUP_THUMB * 3; // 768
const bytesOf = (x) => (x && typeof x.length === 'number' && typeof x !== 'string' ? x : null);

/** faceBytes(thumb) → 12 bytes: the mean luma of each of 12 equal buckets across the thumbnail's pixels. */
export function faceBytes(thumb) {
  const t = bytesOf(thumb);
  const out = new Uint8Array(12);
  if (!t || t.length !== THUMB_LEN) return out;
  const pixels = THUMB_LEN / 3; // 256
  const sums = new Array(12).fill(0), counts = new Array(12).fill(0);
  for (let p = 0; p < pixels; p++) {
    const r = t[p * 3] | 0, g = t[p * 3 + 1] | 0, b = t[p * 3 + 2] | 0;
    const luma = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    const bucket = Math.min(11, Math.floor((p * 12) / pixels));
    sums[bucket] += luma; counts[bucket] += 1;
  }
  for (let k = 0; k < 12; k++) out[k] = counts[k] ? Math.min(255, Math.max(0, Math.round(sums[k] / counts[k]))) : 0;
  return out;
}

/** frameFace(thumb) → the frame's face: the 12 bytes, the one folded integer, and the codec's shield value. */
export function frameFace(thumb) {
  const bytes = faceBytes(thumb);
  const face = foldCode(bytes);
  if (face == null) return null;
  return { bytes, face, shield: shield(face) };
}

/** facesRoundTrip(thumb) → the fold is lossless: the folded integer unfolds back to the same 12 bytes. */
export function facesRoundTrip(thumb) {
  const bytes = faceBytes(thumb);
  const face = foldCode(bytes);
  if (face == null) return false;
  const back = unfoldCode(face);
  if (!back || back.length !== 12) return false;
  for (let i = 0; i < 12; i++) if (back[i] !== bytes[i]) return false;
  return true;
}

export default { faceBytes, frameFace, facesRoundTrip };
