// vendor.mjs — the estate organs FallVision reuses, pinned by the SHA-256 of their bytes to the commit they came from.
// FallVision rebuilds none of these: it vendors them byte for byte and holds itself to that. `--check` recomputes each
// hash and fails on any drift, so CI proves the organ in this repo is the one that was gated in its own.
//   node scripts/vendor.mjs            → (re)write vendor/SOURCE.json from the pins below
//   node scripts/vendor.mjs --check    → every vendored file still has the exact bytes it was pinned at
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';

export const VENDORED = {
  'vendor/weave/recall.mjs': { repo: 'sjgant80-hub/the-weave', path: 'src/recall.mjs', commit: '6e0a5dc002f03cadcec5321e733f4d12fead4c1b', sha256: '50df35dbccc0bbe02b55bd77ae07ac9f42cd7b8987f65b9fd3064614bbf7cbde', why: 'grounded recall: quote the transcript or refuse (pure, no model)' },
  'vendor/seam/assertion.mjs': { repo: 'sjgant80-hub/assertion-store', path: 'vendor/seam/assertion.mjs', commit: '890dd17a0bcf6824014fa72b093fc49484e43398', sha256: '9e95145009312e3a9b6e3473e1e7845d11532c6d58f60e261c8416913c3a1201', why: 'the DSI-bridge sealed record + one-way guard (seal/crossIn/ground/meter)' },
  'vendor/seam/farend.mjs': { repo: 'sjgant80-hub/assertion-store', path: 'vendor/seam/farend.mjs', commit: '890dd17a0bcf6824014fa72b093fc49484e43398', sha256: '503c16d1f4342d2bc1613b40305766b404107de087d4a18185eb8663254b5e16', why: 'the evidence-receipts far end: receive() crosses a record and returns a signed receipt' },
  'vendor/airgap/egress.mjs': { repo: 'sjgant80-hub/airgap-prover', path: 'egress.mjs', commit: 'bed6b716ddb2d361edb68c3a7785459b30e8de98', sha256: 'df21e31f009fdadbcc7e73bff3a3b274d1fb85180f68b470b61aafa0b8b61d12', why: 'the egress verdict kernel: classify a capture as CLEAN or CAUGHT (pcap vantage)' },
  'vendor/twelve-faces/fold12.mjs': { repo: 'sjgant80-hub/twelve-faces', path: 'src/fold12.mjs', commit: '9297c1ace38b47921c7081d61783002dcc43f471', sha256: 'a50bc72d916ad30e717635d494c995e3adce2e09e331bf4dcac47edd0dda1e80', why: 'the primorial fold (Thomas Frumkin): 12 bytes <-> one integer — a frame thumbnail becomes a 12-byte face' },
  'vendor/fall-remember/fall-remember.mjs': { repo: 'sjgant80-hub/fall-remember', path: 'fall-remember.mjs', commit: 'd6be032c03855aac6aa0fd1a8b4c6a06cd6e93e3', sha256: '6f7d81915d66b91bb488bf98f5be98f63122fad618c12b9062821211bdd31f80', why: 'content-addressed memory: what was watched is remembered (12-chamber store)' },
  'vendor/fall-remember/cam.mjs': { repo: 'sjgant80-hub/fall-remember', path: 'cam.mjs', commit: 'd6be032c03855aac6aa0fd1a8b4c6a06cd6e93e3', sha256: 'f28483c3993ccb1b2e5a1bfc2a23e245b3ad3f90d4a8f75aca918226e3d2c1d7', why: 'the golden-angle balance metric fall-remember composes (zero-dep dependency of the above)' },
};

const sha = (b) => createHash('sha256').update(b).digest('hex');

if (process.argv[1] && process.argv[1].endsWith('vendor.mjs')) {
  const entries = Object.entries(VENDORED);
  if (process.argv[2] === '--check') {
    const bad = entries.filter(([f, v]) => !existsSync(f) || sha(readFileSync(f)) !== v.sha256).map(([f]) => f);
    console.log(bad.length ? `VENDOR DRIFT: ${bad.join(', ')}` : `vendor ok: ${entries.length} organs, every byte as pinned`);
    process.exit(bad.length ? 1 : 0);
  }
  const files = Object.fromEntries(entries.map(([f, v]) => [f, { repo: v.repo, path: v.path, commit: v.commit, sha256: v.sha256, why: v.why }]));
  writeFileSync('vendor/SOURCE.json', JSON.stringify({ v: 'fallvision-vendor/1', note: 'estate organs reused byte for byte; held by scripts/vendor.mjs --check', files }, null, 1) + '\n');
  console.log(`vendor/SOURCE.json: ${entries.length} organs pinned`);
}
