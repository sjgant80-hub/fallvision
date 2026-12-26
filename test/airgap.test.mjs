// airgap.test.mjs — the egress verdict kernel FallVision reuses from airgap-prover, re-proven here. The live walk
// measures egress at the browser vantage (0 cross-origin with the cloud lane off); this is the estate's own egress
// classifier, vendored byte-for-byte, that renders CLEAN vs CAUGHT at the host / network-namespace vantage in CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classify, LOCAL, EGRESS, DECLARED, LINKLOCAL } from '../vendor/airgap/egress.mjs';

test('the vendored egress kernel classifies a destination (loopback local, a public IP egress, a declared peer admitted)', () => {
  assert.equal(classify(4, [127, 0, 0, 1], []), LOCAL);
  assert.equal(classify(4, [169, 254, 0, 1], []), LINKLOCAL);
  assert.equal(classify(4, [8, 8, 8, 8], []), EGRESS); // a phone-home to 8.8.8.8 is caught
  assert.equal(classify(4, [10, 0, 0, 5], ['10.0.0.0/8']), DECLARED); // only a declared peer is admitted
  assert.equal(classify(4, [10, 0, 0, 5], []), EGRESS); // with no declared peers, even a private IP is egress
});
