// timestamps.mjs — FallVision's time + frame-budget kernel, ported byte-faithful from the Watch skill's frames.py
// (parse_time / format_time / auto_fps / auto_fps_focus / _even_indices / parse_timestamps / merge_frames). PURE and
// deterministic: no ffmpeg, no network, no clock. The pixel/decode I/O that these numbers drive is injected by the
// caller (ffmpeg in the native skill, a <canvas> in the browser), so this file holds nothing that can reach out.
//   parseTime(v)                 → seconds for SS | MM:SS | HH:MM:SS, null for blank, throws on garbage (a validator)
//   formatTime(s)                → "MM:SS" or "H:MM:SS"
//   autoFps(dur,max) / autoFpsFocus(dur,max) → [fps, targetFrames] (full-scan vs zoomed-in budgets)
//   evenIndices(count,n)         → indices of n evenly-spaced items (first + last kept)
//   parseTimestamps(v)           → sorted unique seconds from a comma list (throws on a garbage token)
//   mergeFrames(primary,pinned)  → one chronological list, reindexed 0..n-1 (pinned cues never dropped)
export const MAX_FPS = 2.0;

const isNum = (p) => {
  const t = String(p).trim();
  return t !== '' && /^[+-]?((\d+(\.\d*)?)|(\.\d+))([eE][+-]?\d+)?$/.test(t) && Number.isFinite(Number(t));
};
// toNum(x) → a finite number, 0 for anything that is not plainly numeric. Total: it never triggers a toxic
// valueOf/toString (it only calls Number on a string or a number), so hostile input can never throw.
const toNum = (x) => { const v = typeof x === 'number' ? x : typeof x === 'string' ? Number(x) : NaN; return Number.isFinite(v) ? v : 0; };
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };

/** parseTime(value) → a finite non-negative SS, MM:SS or HH:MM:SS time in seconds; null for blank; throws on garbage. */
export function parseTime(value) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const parts = String(value).trim().split(':');
  if (parts.length > 3) throw new RangeError('Invalid time; expected finite non-negative SS, MM:SS, or HH:MM:SS.');
  const numbers = parts.map((p) => {
    if (!isNum(p)) throw new RangeError('Invalid time; expected finite non-negative SS, MM:SS, or HH:MM:SS.');
    return Number(p);
  });
  if (numbers.some((n) => !Number.isFinite(n) || n < 0)) throw new RangeError('Invalid time.');
  if (parts.length > 1) {
    const tail = numbers.slice(1), head = numbers.slice(0, -1);
    if (tail.some((n) => n >= 60) || head.some((n) => n !== Math.trunc(n))) throw new RangeError('Invalid time.');
  }
  return [...numbers].reverse().reduce((acc, n, i) => acc + n * 60 ** i, 0);
}

/** formatTime(seconds) → rounded clock string. */
export function formatTime(seconds) {
  const total = Math.round(toNum(seconds));
  const hours = Math.floor(total / 3600), rem = total % 3600, minutes = Math.floor(rem / 60), sec = rem % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hours ? `${hours}:${pad(minutes)}:${pad(sec)}` : `${pad(minutes)}:${pad(sec)}`;
}

function clampFps(fps, durationSeconds, maxFrames) {
  const f = Math.min(fps, MAX_FPS);
  const target = Math.min(maxFrames, Math.max(1, Math.round(f * durationSeconds)));
  return [f, target];
}

/** autoFps(duration, maxFrames) → [fps, target] budgeting a full-video scan: short clips dense, long clips capped. */
export function autoFps(durationSeconds, maxFrames = 100) {
  const d = toNum(durationSeconds), mf = Math.max(1, Math.trunc(toNum(maxFrames)));
  if (!(d > 0)) return [1.0, 1];
  let target;
  if (d <= 30) target = Math.min(mf, Math.max(12, Math.round(d)));
  else if (d <= 60) target = Math.min(mf, 40);
  else if (d <= 180) target = Math.min(mf, 60);
  else if (d <= 600) target = Math.min(mf, 80);
  else target = mf;
  return clampFps(target / d, d, mf);
}

/** autoFpsFocus(duration, maxFrames) → denser budget for a user-chosen range (zooming in for detail). */
export function autoFpsFocus(durationSeconds, maxFrames = 100) {
  const d = toNum(durationSeconds), mf = Math.max(1, Math.trunc(toNum(maxFrames)));
  if (!(d > 0)) return [Math.min(MAX_FPS, 2.0), 2];
  let target;
  if (d <= 5) target = Math.min(mf, Math.max(10, Math.round(d * 6)));
  else if (d <= 15) target = Math.min(mf, Math.max(30, Math.round(d * 4)));
  else if (d <= 30) target = Math.min(mf, 60);
  else if (d <= 60) target = Math.min(mf, 80);
  else target = mf;
  return clampFps(target / d, d, mf);
}

/** evenIndices(count, n) → indices of n evenly-spaced items out of count (first + last kept). */
export function evenIndices(count, n) {
  const c = Math.max(0, Math.trunc(toNum(count))), k = Math.trunc(toNum(n));
  if (k >= c) return Array.from({ length: c }, (_, i) => i);
  if (k <= 1) return [0];
  return Array.from({ length: k }, (_, i) => Math.round((i * (c - 1)) / (k - 1)));
}

/** parseTimestamps(value) → sorted, de-duplicated seconds from a comma list; blank tokens skipped; garbage throws. */
export function parseTimestamps(value) {
  if (!value) return [];
  const out = [];
  for (let token of String(value).split(',')) {
    token = token.trim();
    if (!token) continue;
    const seconds = parseTime(token);
    if (seconds !== null) out.push(Number(seconds));
  }
  return [...new Set(out)].sort((a, b) => a - b);
}

/** mergeFrames(primary, pinned) → one chronological list reindexed 0..n-1; a plain union (pinned cues are never dropped). */
export function mergeFrames(primary, pinned) {
  const a = Array.isArray(primary) ? primary : [], b = Array.isArray(pinned) ? pinned : [];
  const ts = (f) => toNum(prop(f, 'timestamp_seconds'));
  const merged = [...a, ...b]
    .filter((f) => f !== null && typeof f === 'object') // a frame is an object; a primitive cannot carry an index
    .map((f, i) => [f, i])
    .sort((x, y) => (ts(x[0]) - ts(y[0])) || (x[1] - y[1]))
    .map(([f]) => f);
  merged.forEach((frame, i) => { frame.index = i; });
  return merged;
}

export default { MAX_FPS, parseTime, formatTime, autoFps, autoFpsFocus, evenIndices, parseTimestamps, mergeFrames };
