// fuzz.mjs — the fuzz half of the gate: every pure kernel that promises to be TOTAL (never throw on hostile input) is
// hit by witness's fuzz pass. Records fuzz_fns and fuzz_throws into data/gates.json (the mutation half writes the rest).
// The validators that throw BY DESIGN (parseTime, parseTimestamps) are not listed — they are not total by contract.
//   node scripts/fuzz.mjs --witness <path to witness.mjs>
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

export const TOTAL = [
  ['src/dedup.mjs', ['frameDelta', 'dedupeByDeltas', 'framesOrdered', 'noNearDuplicates']],
  ['src/transcript.mjs', ['parseVttText', 'normalizeSegments', 'filterRange', 'formatTranscript', 'secondsFromStamp']],
  ['src/evidence.mjs', ['identityText', 'buildRecord', 'makeEvidence', 'shapeWhy', 'verifyEvidence', 'crossOneWay']],
  ['src/frameface.mjs', ['faceBytes', 'frameFace', 'facesRoundTrip']],
  ['src/timestamps.mjs', ['formatTime', 'autoFps', 'autoFpsFocus', 'evenIndices', 'mergeFrames']],
  ['vendor/weave/recall.mjs', ['terms', 'buildIndex', 'search', 'coverage', 'missingTerms', 'sentences', 'bestQuote', 'rank', 'recall', 'verdict']],
];

const args = process.argv.slice(2);
const witness = args[args.indexOf('--witness') + 1];
if (!witness || !existsSync(witness)) { console.error('usage: node scripts/fuzz.mjs --witness <witness.mjs>'); process.exit(2); }

let fns = 0, throwers = [];
for (const [file, names] of TOTAL) {
  for (const fn of names) {
    fns++;
    const r = spawnSync(process.execPath, [witness, 'fuzz', file, fn], { encoding: 'utf8', maxBuffer: 32 << 20 });
    const threw = r.status !== 0;
    if (threw) { throwers.push(`${file}:${fn}`); console.log(`THROWS  ${file}:${fn}  ${(r.stdout || r.stderr || '').trim().slice(0, 160)}`); }
    else console.log(`total   ${file}:${fn}`);
  }
}
const gates = existsSync('data/gates.json') ? JSON.parse(readFileSync('data/gates.json', 'utf8')) : {};
gates.fuzz_fns = fns; gates.fuzz_throws = throwers.length; gates.fuzz_throwers = throwers;
writeFileSync('data/gates.json', JSON.stringify(gates, null, 1) + '\n');
console.log(`fuzz: ${fns} total kernels, ${throwers.length} throw on hostile input`);
process.exit(throwers.length ? 1 : 0);
