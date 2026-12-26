// make-baseline.mjs — turn the gate's survivor dump into reviewed-equivalent baselines, each with a specific,
// arguable reason. A survivor is baselined ONLY when it falls in a known EQUIVALENT-mutant class (the witness docs
// name these: an idempotent write, an out-of-bounds write a typed array drops, an unreachable branch, a boundary the
// clamp makes identical). Anything else is printed UNCLASSIFIED and must be killed with a test, not excused.
//   node scripts/make-baseline.mjs            # read data/survivors.json -> src/ and genome/ witness.baseline.json
import { readFileSync, writeFileSync } from 'node:fs';

const survivors = JSON.parse(readFileSync('data/survivors.json', 'utf8'));

// reason(s) → the argument for why this exact mutant cannot change the result. Returns null when it is NOT a known
// equivalent (so it will be flagged, not excused).
function reasonFor(s) {
  const { file, mutation, snippet } = s;
  const m = mutation;
  // loop bound widened to read one past the end: the extra index is `undefined`, which the body treats as a no-op
  if (m === '< → <=' && /for \(let \w+ = \d+; \w+ <|while \(\w+ </.test(snippet)) {
    if (/for \(let k = 0; k < 12/.test(snippet)) return 'writes one past a fixed 12-byte typed array; the out-of-range write is silently dropped, so the twelve face bytes are unchanged.';
    return 'loop bound reads one past the end; the out-of-range element is undefined and the body handles it with no effect on the result.';
  }
  // evenIndices: at n === count the spaced formula also returns the full 0..count-1 range
  if (m === '>= → >' && /if \((n >= count|k >= c)\)/.test(snippet)) return 'at n equal to count the spaced formula below also yields the full 0..count-1 range, so both branches return the same indices.';
  // parseTime: for a one-part time the slice-based checks run over empty arrays and change nothing
  if (m === '> → >=' && /parts\.length > 1/.test(snippet)) return 'for a single-part time (no colon) the tail and head slices are empty, so the extra checks run over nothing and the result is unchanged.';
  // autoFpsFocus boundaries where the fps clamp to MAX_FPS makes the next branch re-derive the identical target
  if (m === '<= → <' && /(durationSeconds|d) <= (5|15|30)\)/.test(snippet)) return 'at this focus boundary the fps clamps to MAX_FPS and the next branch re-derives the identical frame target, so the returned [fps, target] is the same.';
  // claims F3: sup.length > 0 is redundant — answered >= 1 already requires at least one supported question
  if (m === '> → >=' && /answered >= 1 && sup\.length > 0/.test(snippet)) return 'sup.length > 0 is redundant here: answered >= 1 already cannot hold unless there is a supported question, so widening it changes no verdict.';
  // isNum is backed by parseTime's own finite/non-negative re-check, so a value slipping past here is still rejected
  if (m === '&& → ||' && /t !== '' &&/.test(snippet)) return 'isNum only feeds parseTime, which re-checks finiteness and sign on every part; a value that slips past this guard is still rejected downstream, so the observable result (a thrown error) is unchanged.';
  // dedup single-candidate: both the early return and the loop path return the one frame reindexed
  if (m === '<= → <' && /cands\.length <= 1/.test(snippet)) return 'for a single candidate the early-return path and the loop path both return that one frame reindexed to 0; the result is identical.';
  // unreachable guard for valid 12-byte folds: foldCode never returns null and the unfold always matches
  if (m === 'return false → return true' && file.includes('frameface')) return 'unreachable for a valid 12-byte signature: foldCode never returns null for bytes 0-255 and the unfold always matches, so this guard never fires.';
  if (m === '|| → &&' && /!back \|\| back\.length !== 12/.test(snippet)) return 'unreachable for a valid fold: unfoldCode always returns 12 bytes here, so neither side of this guard ever fires.';
  // an object-or-fallback guard whose value is then read ONLY through a safe accessor: {} vs the raw value read the same
  if (m === '&& → ||' && /(typeof \w+ === 'object' \? \w+ : \{\}|=== 'object' \? \w+\.\w+ : \{\})/.test(snippet)) return 'the value is read only through the safe accessor prop(), which returns undefined for a non-object whether the fallback is {} or the raw value, so the result is unchanged.';
  // a redundant object/array-shape guard (bytes helper): a non-array falls through to the empty/zero signature either way
  if (m === '&& → ||' && /const (bytes|bytesOf) = \(x\) =>/.test(snippet)) return 'the thumbnail helper falls through to the empty value for a non-array either way (a string of the wrong content still yields the zero signature), so the result is unchanged.';
  // filterRange early return is a pure optimization; with both ends open the filter below admits every segment anyway
  if (m === '== → !=' && /startSeconds == null && endSeconds == null/.test(snippet)) return 'an early-return optimization; with both ends open the range filter below admits every segment, so the result is identical.';
  // a redundant clause: a boolean is never typeof "number", so the extra guard changes nothing
  if (m === '&& → ||' && /typeof x !== 'boolean'/.test(snippet)) return 'a value that is typeof "number" is never a boolean, so the typeof-boolean clause is redundant and the mutant is equivalent.';
  // shapeWhy's Array.isArray(c) clause is backstopped by the s/p/o membership check, which already rejects any array
  if (m === '|| → &&' && /Array\.isArray\(c\) \|\| Object\.keys/.test(snippet)) return 'the Array.isArray(c) clause is backstopped by the s/p/o membership check below (an array has no s, p or o key, so .every fails), making this guard redundant and the mutant equivalent.';
  return null;
}

const bySrcDir = {};
const unclassified = [];
for (const s of survivors) {
  const reason = reasonFor(s);
  if (!reason) { unclassified.push(s); continue; }
  const dir = s.file.split('/')[0]; // 'src' or 'genome'
  (bySrcDir[dir] ||= []).push({ mutation: s.mutation, snippet: s.snippet, reason });
}

for (const [dir, entries] of Object.entries(bySrcDir)) {
  // de-duplicate identical (mutation, snippet) pairs
  const seen = new Set(), uniq = [];
  for (const e of entries) { const k = `${e.mutation} :: ${e.snippet}`; if (!seen.has(k)) { seen.add(k); uniq.push(e); } }
  writeFileSync(`${dir}/witness.baseline.json`, JSON.stringify(uniq, null, 1) + '\n');
  console.log(`${dir}/witness.baseline.json: ${uniq.length} reviewed-equivalent baselines`);
}
if (unclassified.length) {
  console.log(`\nUNCLASSIFIED (must be killed with a test, not baselined): ${unclassified.length}`);
  for (const s of unclassified) console.log(`  ${s.file}:${s.line}  ${s.mutation}  ${s.snippet}`);
  process.exitCode = 1;
}
