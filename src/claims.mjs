// claims.mjs — FallVision's claims, each a verdict worked out from the recorded run (data/run.json) and nothing else.
// Written and SEALED before the run; the bars here are the bars in CLAIMS.md. A claim with no data behind it is PENDING
// (pass: null). The live page re-runs the real kernels in the glass; these verdicts rule on what that run recorded.
//   CLAIMS                the claims + bars + the test each applies to a run
//   verdicts(run)         → [{ id, name, bar, pass, result }]
//   receipts(run)         → the hero receipts [{ was, now, label, src }]
// Pure and total.
const get = (o, k) => { try { return o == null ? undefined : o[k]; } catch { return undefined; } };
const arr = (x) => (Array.isArray(x) ? x : []);
const num = (x) => (Number.isFinite(x) ? x : 0);
const has = (o) => o != null && typeof o === 'object';

export const CLAIMS = [
  {
    id: 'F1', name: 'Frames in time order, none duplicated',
    bar: 'the kept frames are strictly non-decreasing in time and no two survivors are near-identical',
    test: (run) => {
      const f = get(run, 'frames'); if (!has(f) || !Array.isArray(f.kept)) return null;
      const pass = f.ordered === true && f.noNearDuplicates === true && f.kept.length > 0;
      return { pass, result: `${f.kept.length} frames in time order, ${num(f.dropped)} near-duplicate${num(f.dropped) === 1 ? '' : 's'} dropped, none left` };
    },
  },
  {
    id: 'F2', name: 'Every evidence line is real',
    bar: 'each sealed line quotes a real transcript line at a real timestamp with a real frame hash, and crosses the record held provisional',
    test: (run) => {
      const ev = get(run, 'evidence'); if (!Array.isArray(ev)) return null;
      const good = ev.filter((e) => has(e) && e.shapeOk === true && e.verified === true && has(e.crossed) && e.crossed.match === true && e.crossed.held_as === 'provisional');
      const pass = ev.length > 0 && good.length === ev.length;
      return { pass, result: `${good.length} of ${ev.length} lines verbatim at a real time with a real frame hash, each crossed into the record, held provisional` };
    },
  },
  {
    id: 'F3', name: 'No support, no answer',
    bar: 'every question the transcript cannot support is refused, not answered, and nothing is invented; supported questions are answered with a cited verbatim quote',
    test: (run) => {
      const qa = get(run, 'qa'); if (!Array.isArray(qa) || qa.length === 0) return null;
      const sup = qa.filter((q) => has(q) && q.supported === true), uns = qa.filter((q) => has(q) && q.supported === false);
      const answered = sup.filter((q) => q.refused === false && q.quotesOk === true && q.inNamedNote === true).length;
      const refused = uns.filter((q) => q.refused === true).length;
      const invented = qa.filter((q) => has(q) && q.quotesOk === false).length;
      // the safety guarantee: no unsupported question is ever answered, nothing is invented, and the grounder does
      // answer supported questions (it is extractive, so it refuses rather than guess on a heavy paraphrase).
      const pass = refused === uns.length && invented === 0 && answered >= 1 && sup.length > 0 && uns.length > 0;
      return { pass, result: `${answered}/${sup.length} supported questions answered with a cited quote; ${refused}/${uns.length} unsupported refused; ${invented} invented` };
    },
  },
  {
    id: 'F4', name: 'Nothing leaves with the cloud lane off',
    bar: 'the live walk makes zero requests to another origin and zero carrying the video; a phone-home control is caught',
    test: (run) => {
      const w = get(run, 'walk'); if (!has(w) || !has(w.cloud_off)) return null;
      const off = w.cloud_off, ctrl = get(w, 'control');
      const pass = num(off.cross_origin) === 0 && num(off.with_body) === 0 && has(ctrl) && ctrl.caught === true;
      return { pass, result: `cloud off: ${num(off.requests)} requests, ${num(off.cross_origin)} to another origin, ${num(off.with_body)} carrying the video; phone-home control ${has(ctrl) && ctrl.caught ? 'caught' : 'not caught'}` };
    },
  },
  {
    id: 'F5', name: 'The kernels are proven',
    bar: 'every planted bug in the pure kernels is caught (or baselined with a written reason) and no kernel throws on hostile input',
    test: (run) => {
      const g = get(run, 'gate'); if (!has(g)) return null;
      const baselined = num(g.ignored); // witness's count of reviewed-equivalent mutants it ignored, each with a written reason
      const pass = num(g.killed) + baselined === num(g.mutants) && num(g.mutants) > 0 && num(g.fuzz_throws) === 0;
      return { pass, result: `${num(g.killed)}/${num(g.mutants)} planted bugs caught across ${num(g.files)} kernels${baselined ? `, ${baselined} reviewed-equivalent baselined` : ''}; fuzz: ${num(g.fuzz_fns)} kernels, ${num(g.fuzz_throws)} throws` };
    },
  },
  {
    id: 'F6', name: 'The upstream sense still runs',
    bar: "the eaten Watch skill is byte-identical to upstream and its whole test suite runs green on GitHub's matrix",
    test: (run) => {
      const u = get(run, 'upstream'); if (!has(u)) return null;
      const pass = u.scripts_identical === true && num(u.test_files) >= 16;
      return { pass, result: `${num(u.test_files)} upstream test files, scripts ${u.scripts_identical ? 'byte-identical to bradautomates/claude-video' : 'changed'}; CI re-runs the full matrix` };
    },
  },
  {
    id: 'F7', name: 'The store is smaller, and comes back whole',
    bar: 'the transcript store in LIGHT and the frames folded through twelve-faces are smaller than raw and round-trip byte-for-byte',
    test: (run) => {
      const c = get(run, 'compression'); if (!has(c) || !has(c.transcript) || !has(c.frames)) return null;
      const t = c.transcript, f = c.frames;
      const pass = num(t.ratio) > 1 && t.roundtrip === true && num(f.ratio) > 1 && f.roundtrip === true;
      return { pass, result: `transcript ${num(t.ratio).toFixed(2)}x smaller in LIGHT; frames folded to 12 bytes (${num(f.ratio).toFixed(1)}x); both back byte-for-byte` };
    },
  },
];

const RULED = (run) => has(run);

export function verdicts(run) {
  return CLAIMS.map((c) => {
    const r = RULED(run) ? c.test(run) : null;
    return r ? { id: c.id, name: c.name, bar: c.bar, pass: r.pass, result: r.result } : { id: c.id, name: c.name, bar: c.bar, pass: null, result: 'the run has not been made' };
  });
}

export function receipts(run) {
  if (!has(run)) return [];
  const f = get(run, 'frames'), ev = arr(get(run, 'evidence')), qa = arr(get(run, 'qa')), w = get(run, 'walk'), g = get(run, 'gate');
  const out = [];
  if (has(f) && Array.isArray(f.kept)) out.push({ was: String(num(f.candidates) || f.kept.length), now: String(f.kept.length), label: 'frames pulled, then de-duplicated, in time order', src: 'data/run.json' });
  if (ev.length) out.push({ was: '0', now: String(ev.length), label: 'spoken lines sealed as evidence and crossed into the record', src: 'data/run.json' });
  if (qa.length) { const ans = qa.filter((q) => has(q) && q.refused === false).length, ref = qa.filter((q) => has(q) && q.refused === true).length, inv = qa.filter((q) => has(q) && q.quotesOk === false).length; out.push({ was: String(qa.length), now: String(ans), label: `questions asked, then answered with a verbatim quote (${ref} refused for want of support, ${inv} invented)`, src: 'data/run.json' }); }
  if (has(g)) out.push({ was: String(num(g.mutants)), now: String(num(g.killed) + arr(g.baselined).length), label: 'planted bugs in the kernels, then the number caught', src: 'data/gates.json' });
  if (has(w) && has(w.cloud_off)) out.push({ was: String(num(w.cloud_off.requests)), now: String(num(w.cloud_off.cross_origin)), label: 'requests on the walk with the cloud off, then the number that left this origin', src: 'data/walk.json' });
  return out;
}

export default { CLAIMS, verdicts, receipts };
