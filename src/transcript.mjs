// transcript.mjs — FallVision's transcript-shape kernel, ported byte-faithful from the Watch skill's transcribe.py
// (WebVTT parse, overlap de-dupe, range filter, the "[MM:SS] text" formatter) plus normalize for a WhisperX/JSON
// segments array. PURE and total: it shapes text the I/O layer already fetched (captions, a local WhisperX run, or an
// in-browser Whisper pass) and NEVER reaches the network. Hostile input never throws — it returns empty / {ok:false}.
//   secondsFromStamp(stamp)             → seconds for "HH:MM:SS.mmm" | "MM:SS,mmm"
//   parseVttText(text)                  → [{start,end,text}] from WebVTT bytes
//   normalizeSegments(data)             → { ok, why, segments } from a {segments:[{start,end,text}]} object
//   filterRange(segs, lo, hi)           → segments overlapping [lo,hi] (nulls = open ends)
//   formatTranscript(segs)              → the "[MM:SS] line" transcript a person (or the grounder) reads
const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const num = (x) => typeof x === 'number' && Number.isFinite(x) && typeof x !== 'boolean';

const TIME = '(?:[0-9]{2,}:)?[0-5][0-9]:[0-5][0-9][.,][0-9]{3}';
const TIMING_RE = new RegExp(`^\\s*(${TIME})\\s+-->\\s+(${TIME})(\\s+.*)?$`);
const TAG_RE = /<[^>]*>/g;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

function unescapeHtml(s) {
  return str(s).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, body) => {
    if (body[0] === '#') {
      const cp = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return Object.prototype.hasOwnProperty.call(ENT, body) ? ENT[body] : m;
  });
}

/** secondsFromStamp("00:01.000") → 1.0 */
export function secondsFromStamp(stamp) {
  const parts = str(stamp).replace(',', '.').split(':');
  return [...parts].reverse().reduce((acc, p, i) => acc + (Number(p) || 0) * 60 ** i, 0);
}

function dedupeVtt(segments) {
  const out = [];
  for (const seg of segments) {
    if (out.length && seg.start < out[out.length - 1].end && seg._display === out[out.length - 1]._display) {
      const prev = out[out.length - 1];
      if (seg.text === prev.text || seg.text.startsWith(prev.text + ' ')) {
        prev.text = seg.text;
        prev.end = Math.max(prev.end, seg.end);
        continue;
      }
    }
    out.push({ ...seg });
  }
  return out;
}

/** parseVttText(text) → [{start,end,text}] from the bytes of a WebVTT caption track. */
export function parseVttText(text) {
  const lines = str(text).replace(/^\ufeff/, '').split(/\r\n|\r|\n/);
  const segments = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^(NOTE(\s|$)|STYLE$|REGION$)/.test(line)) {
      i += 1;
      while (i < lines.length && lines[i] !== '') i += 1;
      continue;
    }
    const match = TIMING_RE.exec(line);
    if (!match) { i += 1; continue; }
    const start = secondsFromStamp(match[1]), end = secondsFromStamp(match[2]);
    const display = str(match[3]).trim();
    i += 1;
    const payload = [];
    while (i < lines.length && lines[i] !== '') {
      if (TIMING_RE.test(lines[i])) break;
      payload.push(lines[i]);
      i += 1;
    }
    const built = payload.map((part) => unescapeHtml(part.replace(TAG_RE, '')).trim()).join(' ').trim();
    if (built && end >= start) segments.push({ start, end, text: built, _display: display });
  }
  return dedupeVtt(segments).map((s) => ({ start: s.start, end: s.end, text: s.text }));
}

/** normalizeSegments(data) → validate and normalize a {segments:[{start,end,text}]} object (WhisperX / JSON). */
export function normalizeSegments(data) {
  if (data == null || typeof data !== 'object' || !Array.isArray(data.segments)) return { ok: false, why: 'expected an object with a segments array', segments: [] };
  const out = [];
  let previous = -1.0;
  for (const segment of data.segments) {
    if (segment == null || typeof segment !== 'object') return { ok: false, why: 'invalid segment', segments: [] };
    let { start, end } = segment; const text = segment.text;
    if (!num(start) || !num(end)) return { ok: false, why: 'invalid segment timestamps', segments: [] };
    start = Number(start); end = Number(end);
    if (start < 0 || end < start || start < previous || typeof text !== 'string' || !text.trim()) return { ok: false, why: 'invalid segment timestamps or text', segments: [] };
    previous = start;
    out.push({ start: Math.round(start * 1e6) / 1e6, end: Math.round(end * 1e6) / 1e6, text: text.trim() });
  }
  return { ok: true, why: '', segments: out };
}

/** filterRange(segments, startSeconds, endSeconds) → segments overlapping the window; nulls mean open ends. */
export function filterRange(segments, startSeconds, endSeconds) {
  if (startSeconds == null && endSeconds == null) return arr(segments);
  const lo = startSeconds == null ? -Infinity : startSeconds, hi = endSeconds == null ? Infinity : endSeconds;
  return arr(segments).filter((seg) => seg && seg.end >= lo && seg.start <= hi);
}

/** formatTranscript(segments) → the "[MM:SS] line" block the grounder and a person read. */
export function formatTranscript(segments) {
  return arr(segments)
    .filter((s) => s && num(s.start))
    .map((s) => `[${String(Math.floor(Math.floor(s.start) / 60)).padStart(2, '0')}:${String(Math.floor(s.start) % 60).padStart(2, '0')}] ${str(s.text)}`)
    .join('\n');
}

export default { secondsFromStamp, parseVttText, normalizeSegments, filterRange, formatTranscript };
