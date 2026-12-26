// dedup.mjs — FallVision's near-duplicate frame kernel, ported byte-faithful from the Watch skill's frames.py
// (_frame_delta, _dedupe_by_deltas, and the DEDUP_THUMB/DEDUP_THRESHOLD constants). PURE and total: it never decodes
// a pixel or touches a file — it takes the 16x16 RGB thumbnails the I/O layer already decoded (ffmpeg in the native
// skill, a <canvas> in the browser) and decides which frames are the same. Hostile input never throws.
//   frameDelta(a, b)                 → mean absolute per-channel difference (0-255), Infinity if lengths differ
//   dedupeByDeltas(cands, thumbs, t) → { survivors, dropped } greedily drop frames within t of the last KEPT thumbnail
//   framesOrdered(frames)            → true when timestamps are non-decreasing and indices are 0..n-1
//   noNearDuplicates(thumbs, t)      → true when no two consecutive thumbnails are within t (the F1 bar)
export const DEDUP_THUMB = 16;      // frames downscaled to 16x16 RGB before comparison
export const DEDUP_THRESHOLD = 2.0; // mean per-channel diff at or below this => near-identical

const bytes = (x) => (x && typeof x.length === 'number' && typeof x !== 'string' ? x : null);

/** frameDelta(a, b) → mean |a_i - b_i| over two equal-length byte thumbnails; Infinity when they do not line up. */
export function frameDelta(a, b) {
  const x = bytes(a), y = bytes(b);
  if (!x || !y || x.length === 0 || x.length !== y.length) return Infinity;
  let sum = 0;
  for (let i = 0; i < x.length; i++) sum += Math.abs((x[i] | 0) - (y[i] | 0));
  return sum / x.length;
}

/** dedupeByDeltas(candidates, thumbs, threshold) → greedily keep a frame only when it differs from the last KEPT
 *  thumbnail by more than threshold; survivors are reindexed 0..n-1. Fail-open: thumbs not 1:1 with candidates => no-op. */
export function dedupeByDeltas(candidates, thumbs, threshold = DEDUP_THRESHOLD) {
  const cands = Array.isArray(candidates) ? candidates : [], th = Array.isArray(thumbs) ? thumbs : [];
  if (th.length !== cands.length || cands.length <= 1) {
    const survivors = cands.map((c, i) => ({ ...c, index: i }));
    return { survivors, dropped: 0 };
  }
  const kept = [cands[0]];
  let last = th[0], droppedN = 0;
  for (let i = 1; i < cands.length; i++) {
    if (frameDelta(th[i], last) <= threshold) droppedN++;
    else { kept.push(cands[i]); last = th[i]; }
  }
  const survivors = kept.map((c, i) => ({ ...c, index: i }));
  return { survivors, dropped: droppedN };
}

/** framesOrdered(frames) → timestamps non-decreasing AND index === position for every frame. */
export function framesOrdered(frames) {
  const fs = Array.isArray(frames) ? frames : [];
  for (let i = 0; i < fs.length; i++) {
    if (fs[i] == null) return false;
    if (fs[i].index !== i) return false;
    if (i > 0 && Number(fs[i].timestamp_seconds) < Number(fs[i - 1].timestamp_seconds)) return false;
  }
  return true;
}

/** noNearDuplicates(thumbs, threshold) → no two consecutive thumbnails are within threshold (the kept set is distinct). */
export function noNearDuplicates(thumbs, threshold = DEDUP_THRESHOLD) {
  const th = Array.isArray(thumbs) ? thumbs : [];
  for (let i = 1; i < th.length; i++) if (frameDelta(th[i], th[i - 1]) <= threshold) return false;
  return true;
}

export default { DEDUP_THUMB, DEDUP_THRESHOLD, frameDelta, dedupeByDeltas, framesOrdered, noNearDuplicates };
