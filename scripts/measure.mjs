// measure.mjs — the deterministic re-derivation of the sealed run. It reads the committed fixture (the frames the
// browser cut from the sample clip, and the caption track) and runs the REAL kernels + estate organs over it: dedup,
// ordering, transcript shape, grounded Q&A (the-weave), evidence sealed and CROSSED through assertion-store's own far
// end, and the LIGHT + twelve-faces compression. It folds in the egress walk and the mutation gate if they are on
// disk, records the seal it ran under, and writes data/run.json. CI re-runs this and gets the same run byte for byte.
//   node scripts/measure.mjs
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dedupeByDeltas, framesOrdered, noNearDuplicates, DEDUP_THRESHOLD } from '../src/dedup.mjs';
import { parseVttText } from '../src/transcript.mjs';
import { makeEvidence, seal, shapeWhy, verifyEvidence, identityText } from '../src/evidence.mjs';
import { faceBytes, facesRoundTrip } from '../src/frameface.mjs';
import { buildIndex, recall, verdict } from '../vendor/weave/recall.mjs';
import { receive as farendReceive } from '../vendor/seam/farend.mjs';
import { seal as assertionSeal } from '../vendor/seam/assertion.mjs';
import { pack, unpack } from '../vendor/light/light-store.mjs';
import { FallRemember } from '../vendor/fall-remember/fall-remember.mjs';

const read = (p) => readFileSync(p, 'utf8');
const digestHex = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
const utf8 = (s) => new TextEncoder().encode(s);
const b64ToBytes = (b) => Uint8Array.from(Buffer.from(b, 'base64'));

const fixture = JSON.parse(read('data/fixture/frames.json'));
const clip = fixture.clip || { label: 'the sample clip', source: 'the sample clip' };
const vtt = read('data/fixture/clip.vtt');
const { questions } = JSON.parse(read('data/fixture/questions.json'));

// ---- F1: frames in time order, none duplicated (dedup re-derived here from the committed candidates) ----
const cands = fixture.candidates.map((c) => ({ index: c.index, timestamp_seconds: c.timestamp_seconds, hash: c.hash, thumbB64: c.thumbB64 }));
const thumbs = cands.map((c) => b64ToBytes(c.thumbB64));
const { survivors, dropped } = dedupeByDeltas(cands, thumbs, DEDUP_THRESHOLD);
const keptThumbs = survivors.map((s) => thumbs[cands.findIndex((c) => c.hash === s.hash)]);
const kept = survivors.map((s) => ({ index: s.index, timestamp_seconds: s.timestamp_seconds, hash: s.hash, face: Buffer.from(faceBytes(thumbs[cands.findIndex((c) => c.hash === s.hash)])).toString('hex') }));
const frames = { kept, candidates: cands.length, dropped, ordered: framesOrdered(survivors), noNearDuplicates: noNearDuplicates(keptThumbs, DEDUP_THRESHOLD) };

// ---- transcript ----
const segments = parseVttText(vtt).map((s, i) => ({ id: i, start: s.start, end: s.end, text: s.text }));

// ---- F2: evidence sealed here, and CROSSED through assertion-store's own far end ----
const evidence = [];
for (const seg of segments) {
  let frame = kept[0] || { index: null, timestamp_seconds: 0, hash: '' };
  for (const f of kept) if (f.timestamp_seconds <= seg.start + 1e-6) frame = f;
  const ev = makeEvidence(clip, seg, { index: frame.index, timestamp_seconds: frame.timestamp_seconds, hash: frame.hash }, 'captions');
  ev.record = await seal(ev.record, async (s) => digestHex(s));
  const theirs = assertionSeal(ev.record); // assertion-store's independent sealer must agree on the hash
  const receipt = await farendReceive(utf8(JSON.stringify({ v: 'seam/1', record: ev.record })), {});
  evidence.push({
    seg, frame: ev.frame, record: ev.record,
    shapeOk: shapeWhy(ev.record) === null && theirs.ok && theirs.record.sha256 === ev.record.sha256,
    verified: verifyEvidence(ev, segments, kept).ok,
    crossed: { match: receipt.match, held_as: receipt.held_as, record_sha256: receipt.record_sha256 },
  });
}

// ---- F3: grounded Q&A over the transcript (the-weave recall) ----
const items = segments.map((s) => ({ id: s.id, topic: 0, text: s.text }));
const index = buildIndex(items);
const qa = questions.map(({ q, supported }) => {
  const res = recall(index, items, ['transcript'], q);
  const v = verdict(res, items, q);
  return { question: q, supported, refused: res.refused, cited: v.cited, quotesOk: v.quotesOk, inNamedNote: v.inNamedNote };
});

// ---- F7: compression (transcript in LIGHT, frames folded through twelve-faces) ----
const tjson = utf8(JSON.stringify(segments)).length;
const tpacked = pack(segments).bytes.length;
const troundtrip = JSON.stringify(unpack(pack(segments).bytes).value) === JSON.stringify(segments);
const rawThumbBytes = keptThumbs.reduce((a, t) => a + t.length, 0);
const faceByteTotal = kept.length * 12;
const framesRoundtrip = keptThumbs.every((t) => facesRoundTrip(t));
const compression = {
  transcript: { json_bytes: tjson, light_bytes: tpacked, ratio: tpacked ? tjson / tpacked : 0, roundtrip: troundtrip },
  frames: { raw_bytes: rawThumbBytes, face_bytes: faceByteTotal, ratio: faceByteTotal ? rawThumbBytes / faceByteTotal : 0, roundtrip: framesRoundtrip },
};

// ---- F6: the eaten Watch skill is byte-identical to upstream; its suite is present ----
const manifest = existsSync('data/fixture/upstream-manifest.json') ? JSON.parse(read('data/fixture/upstream-manifest.json')) : { files: {} };
const scripts_identical = Object.keys(manifest.files).length > 0 && Object.entries(manifest.files).every(([f, h]) => existsSync(f) && createHash('sha256').update(readFileSync(f)).digest('hex') === h);
const test_files = readdirSync('tests').filter((f) => /^test_.*\.py$/.test(f)).length;
const upstream = { scripts_identical, test_files, source: 'bradautomates/claude-video', scripts: Object.keys(manifest.files).length };

// ---- fold in the egress walk (F4) and the mutation gate (F5) when present ----
const walk = existsSync('data/walk.json') ? JSON.parse(read('data/walk.json')) : null;
let gate = null;
if (existsSync('data/gates.json')) {
  const g = JSON.parse(read('data/gates.json'));
  const reasons = existsSync('src/witness.baseline.json') ? JSON.parse(read('src/witness.baseline.json')) : [];
  gate = { files: Object.keys(g.files || {}).length, mutants: g.total || 0, killed: g.killed || 0, ignored: g.ignored || 0, baselined: reasons, clean: g.clean === true, fuzz_fns: g.fuzz_fns || 0, fuzz_throws: g.fuzz_throws == null ? null : g.fuzz_throws };
}

const seal_sha = existsSync('SEAL.json') ? createHash('sha256').update(readFileSync('SEAL.json')).digest('hex') : null;
const born = (JSON.parse(read('seed.json')).provenance || {}).born || '2026-12-25';

// what was watched is remembered — fall-remember's 12-chamber content-addressed store (stored, then recalled)
const mem = new FallRemember();
const watchText = `${clip.label}: ` + segments.map((s) => s.text).join(' ');
const stored = mem.store({ text: watchText, meta: { source: clip.source, segments: segments.length, evidence: evidence.map((e) => e.record.sha256) } });
const back = stored ? mem.retrieve(clip.label, { k: 1 }) : null;
const remembered = stored ? { address: stored.name, chamber: stored.chamber, recalled: !!(back && back.center && back.center.name === stored.name), note: 'what was watched, in fall-remember\'s 12-chamber content-addressed store' } : null;

const run = {
  v: 'fallvision-run/1', built: born, seal: seal_sha,
  clip, backend: 'captions (edge lane, offline)',
  frames, segments, transcript_text: segments.map((s) => `[${String(Math.floor(s.start / 60)).padStart(2, '0')}:${String(Math.floor(s.start) % 60).padStart(2, '0')}] ${s.text}`).join('\n'),
  evidence, qa, compression, upstream, walk, gate, remembered,
};
writeFileSync('data/run.json', JSON.stringify(run, null, 1) + '\n');
const okE = evidence.every((e) => e.shapeOk && e.verified && e.crossed.match && e.crossed.held_as === 'provisional');
console.log(`run.json: ${kept.length}/${cands.length} frames (ordered ${frames.ordered}, noNearDup ${frames.noNearDuplicates}), ${segments.length} segments, ${evidence.length} evidence lines (all good: ${okE}), qa ${qa.length}, transcript ${compression.transcript.ratio.toFixed(2)}x, frames ${compression.frames.ratio.toFixed(1)}x`);
console.log(`  identityText check sample: ${evidence[0] ? identityText(evidence[0].record).slice(0, 40) : '—'}…`);
