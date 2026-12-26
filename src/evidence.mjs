// evidence.mjs — a watched moment becomes sealed evidence, exactly the shape a document's evidence takes in the
// estate's assertion store. Each line is a seam/1 record: a verbatim transcript quote (claim.o), its timestamp
// (claim.s + check_method) and a hash of the frame shown there (provenance + check_method). The canonical identity
// string is byte-identical to assertion-store's own assertion.mjs / vendor/seam/farend.mjs, so the SHA-256 this
// computes is the SAME one that store's far end recomputes and crosses — a video is evidence like a document.
//
// PURE and total (no network, no crypto import, so it inlines into the offline page): the digest is INJECTED, so Node
// hashes with node:crypto and the browser with WebCrypto, and the identity string is the one both ends already agree on.
//   identityText(record)                     → the exact canonical JSON the record's sha256 covers
//   buildRecord(fields)                       → the six-field seam/1 record (no sha256 yet), status 'provisional'
//   makeEvidence(clip, segment, frame, back)  → { seg, frame, record } for one spoken line + the frame at it
//   shapeWhy(record)                          → null when it is one valid seam/1 record (incl. sha256), else the reason
//   verifyEvidence(ev, segments, frames)      → { ok, quoteReal, timestampReal, frameReal, why } the F2 bar, line by line
//   seal(record, digestHex)                   → the record with sha256 = await digestHex(identityText(record))  [digest injected]
//   crossOneWay(record, computedSha)          → { match, held_as, why } the one-way guard: a sender cannot promote itself
import { formatTime } from './timestamps.mjs';

const str = (x) => { try { return typeof x === 'string' ? x : x == null ? '' : String(x); } catch { return ''; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const prop = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const fold = (v) => str(v).trim().toLowerCase().split(/\s+/).filter(Boolean).join(' ');
const trimOnly = (v) => str(v).trim();
const STATUSES = ['provisional', 'retained', 'outstanding', 'spore'];
const HEX = /^[0-9a-f]{64}$/;
const okText = (v) => typeof v === 'string' && v.trim() !== '' && v.length <= 2000;

/** identityText(record) → the canonical JSON that the record's sha256 is taken over (claim + where from + how checked). */
export function identityText(record) {
  const r = record && typeof record === 'object' ? record : {};
  const c = r.claim && typeof r.claim === 'object' ? r.claim : {};
  return JSON.stringify({ s: fold(c.s), p: fold(c.p), o: fold(c.o), provenance: trimOnly(r.provenance), check_method: trimOnly(r.check_method) });
}

/** buildRecord({s,p,o,provenance,check_method,confidence}) → a six-field seam/1 record held as a proposal (no sha256 yet). */
export function buildRecord(fields) {
  const f = fields !== null && typeof fields === 'object' ? fields : {};
  const cRaw = prop(f, 'confidence');
  const conf = typeof cRaw === 'number' || typeof cRaw === 'string' ? Number(cRaw) : 0;
  return {
    claim: { s: trimOnly(prop(f, 's')), p: trimOnly(prop(f, 'p')), o: trimOnly(prop(f, 'o')) },
    provenance: trimOnly(prop(f, 'provenance')),
    check_method: trimOnly(prop(f, 'check_method')),
    status: 'provisional',
    confidence: Number.isFinite(conf) ? Math.min(1, Math.max(0, conf)) : 0,
  };
}

/** makeEvidence(clip, segment, frame, backend) → one evidence line: the spoken line, the frame at it, and the record. */
export function makeEvidence(clip, segment, frame, backend = 'local') {
  const c = clip && typeof clip === 'object' ? clip : {};
  const seg = { id: segment && segment.id != null ? segment.id : null, start: Number(segment && segment.start) || 0, end: Number(segment && segment.end) || 0, text: str(segment && segment.text) };
  const fr = { index: frame && frame.index != null ? frame.index : null, timestamp_seconds: Number(frame && frame.timestamp_seconds) || 0, hash: str(frame && frame.hash) };
  const at = formatTime(seg.start);
  const record = buildRecord({
    s: `${str(c.label) || str(c.source) || 'video'} @ ${at}`,
    p: 'spoken line',
    o: seg.text,
    provenance: `FallVision ${str(backend) || 'local'} transcript of ${str(c.source) || 'the video'}; frame ${fr.index} sha256 ${fr.hash}`,
    check_method: `Replay ${str(c.source) || 'the video'} at ${at}–${formatTime(seg.end)} and read or hear the line; the frame shown at ${formatTime(fr.timestamp_seconds)} hashes (sha256) to ${fr.hash}`,
    confidence: Number(segment && segment.confidence) || 0,
  });
  return { seg, frame: fr, record };
}

/** shapeWhy(record) → null when it is exactly one valid seam/1 record (six fields, a claim, a sealed sha256), else why. */
export function shapeWhy(record) {
  const r = record;
  if (r == null || typeof r !== 'object' || Array.isArray(r)) return 'the record must be an object';
  const keys = Object.keys(r);
  const want = ['claim', 'provenance', 'check_method', 'status', 'confidence', 'sha256'];
  if (keys.length !== want.length || !want.every((k) => Object.prototype.hasOwnProperty.call(r, k))) return 'the record must carry exactly its six fields';
  const c = r.claim;
  if (c == null || typeof c !== 'object' || Array.isArray(c) || Object.keys(c).length !== 3 || !['s', 'p', 'o'].every((k) => okText(c[k]))) return 'the claim must be a subject, a predicate and an object';
  if (!okText(r.provenance) || !okText(r.check_method)) return 'the provenance and the check method must be text';
  if (!STATUSES.includes(r.status)) return 'unknown status';
  if (!(typeof r.confidence === 'number' && r.confidence >= 0 && r.confidence <= 1)) return 'the confidence must be from 0 to 1';
  if (!(typeof r.sha256 === 'string' && HEX.test(r.sha256))) return 'the record carries no sha256';
  return null;
}

/** verifyEvidence(ev, segments, frames) → the F2 bar for one evidence line: the quote is a real transcript line, at a
 *  real timestamp, and the frame hash is the hash of a real frame — and the record was built from exactly those. */
export function verifyEvidence(ev, segments, frames) {
  const e = ev && typeof ev === 'object' ? ev : {};
  const segs = arr(segments), frs = arr(frames);
  const rec = e.record && typeof e.record === 'object' ? e.record : {};
  const claim = rec.claim && typeof rec.claim === 'object' ? rec.claim : {};
  const quote = str(claim.o);
  const seg = segs.find((s) => s && str(s.text) === quote && Number(s.start) === Number(e.seg && e.seg.start));
  const quoteReal = !!seg && quote !== '';
  const timestampReal = quoteReal && str(claim.s).includes(formatTime(seg.start));
  const fr = frs.find((f) => f && Number(f.index) === Number(e.frame && e.frame.index));
  const hash = str(e.frame && e.frame.hash);
  const frameReal = !!fr && hash !== '' && str(fr.hash) === hash && str(rec.provenance).includes(hash) && str(rec.check_method).includes(hash);
  const ok = quoteReal && timestampReal && frameReal;
  const why = ok ? 'the quote is a real line at a real time, and the frame hash is a real frame' : !quoteReal ? 'the quote is not a verbatim transcript line at that time' : !timestampReal ? 'the record does not name the line\'s timestamp' : 'the frame hash is not the hash of the named frame';
  return { ok, quoteReal, timestampReal, frameReal, why };
}

/** seal(record, digestHex) → the record with its sha256 filled; digestHex(utf8String) is injected (node:crypto | WebCrypto). */
export async function seal(record, digestHex) {
  const sha = await digestHex(identityText(record));
  return { ...record, sha256: sha };
}

/** crossOneWay(record, computedSha) → the far end's guard, in brief: refuse a bad hash; otherwise HOLD it as a
 *  proposal whatever it claims about itself (only the far end's own checker can ever retain it). */
export function crossOneWay(record, computedSha) {
  const r = record !== null && typeof record === 'object' ? record : {};
  const rsha = str(prop(r, 'sha256')), rstatus = str(prop(r, 'status'));
  if (rsha !== str(computedSha)) return { match: false, held_as: 'refused', why: 'the record does not match its own hash' };
  return { match: true, held_as: 'provisional', why: rstatus === 'provisional' ? 'it arrived as a proposal' : `it arrived claiming to be ${rstatus}; a sender cannot promote itself`, record: { claim: prop(r, 'claim'), provenance: prop(r, 'provenance'), check_method: prop(r, 'check_method'), status: 'provisional', confidence: prop(r, 'confidence'), sha256: rsha } };
}

export default { identityText, buildRecord, makeEvidence, shapeWhy, verifyEvidence, seal, crossOneWay };
