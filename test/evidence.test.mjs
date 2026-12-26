// evidence.test.mjs — a watched moment becomes a seam/1 record that assertion-store's OWN far end crosses.
// This is the wiring that makes a video evidence like a document: we build the record here, and prove (1) our SHA-256
// equals the one assertion.mjs seals independently, (2) farend.shape accepts it as one valid seam/1 record, and
// (3) farend.receive() crosses it — match true, held one-way as provisional, record_sha256 equal to ours.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { makeEvidence, buildRecord, seal, shapeWhy, verifyEvidence, identityText, crossOneWay } from '../src/evidence.mjs';
import { seal as assertionSeal } from '../vendor/seam/assertion.mjs';
import { shape as farendShape, receive as farendReceive } from '../vendor/seam/farend.mjs';

const digestHex = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
const utf8 = (s) => new TextEncoder().encode(s);

const clip = { label: 'Elephants Dream (public domain)', source: 'fixture/clip.webm' };
const segments = [
  { id: 0, start: 1.0, end: 3.0, text: 'At the left we can see...' },
  { id: 1, start: 3.0, end: 5.5, text: 'At the right we can see the head-snarlers.' },
];
const frames = [
  { index: 0, timestamp_seconds: 1.0, hash: 'a'.repeat(64) },
  { index: 1, timestamp_seconds: 3.0, hash: 'b'.repeat(64) },
];

test('an evidence line is a valid seam/1 record with the SAME sha256 assertion-store computes', async () => {
  const ev = makeEvidence(clip, segments[1], frames[1], 'in-browser whisper');
  const sealed = await seal(ev.record, digestHex);
  // our identity hash == assertion.mjs's independent seal
  const theirs = assertionSeal(ev.record);
  assert.equal(theirs.ok, true);
  assert.equal(sealed.sha256, theirs.record.sha256, 'FallVision hash must equal assertion-store seal');
  assert.match(sealed.sha256, /^[0-9a-f]{64}$/);
  // it is one valid seam/1 record
  assert.equal(shapeWhy(sealed), null);
  assert.equal(farendShape({ v: 'seam/1', record: sealed }), null);
});

test('assertion-store\'s own far end crosses the record: match, held provisional, hashes agree', async () => {
  const ev = makeEvidence(clip, segments[0], frames[0], 'in-browser whisper');
  const sealed = await seal(ev.record, digestHex);
  const envelope = JSON.stringify({ v: 'seam/1', record: sealed });
  const receipt = await farendReceive(utf8(envelope), {});
  assert.equal(receipt.match, true);
  assert.equal(receipt.held_as, 'provisional'); // the one-way guard: a sender cannot promote itself
  assert.equal(receipt.record_sha256, sealed.sha256);
  assert.equal(receipt.v, 'seam-receipt/1');
  // our own brief one-way guard agrees
  const cross = crossOneWay(sealed, identityText(sealed) && sealed.sha256);
  assert.equal(cross.match, true);
  assert.equal(cross.held_as, 'provisional');
});

test('verifyEvidence (F2): a real line at a real time with a real frame hash passes; tampering fails', async () => {
  const ev = makeEvidence(clip, segments[1], frames[1], 'local');
  await seal(ev.record, digestHex);
  const good = verifyEvidence(ev, segments, frames);
  assert.equal(good.ok, true, good.why);
  // tamper the quote -> not a verbatim line
  const badQuote = { ...ev, record: { ...ev.record, claim: { ...ev.record.claim, o: 'words never spoken' } } };
  assert.equal(verifyEvidence(badQuote, segments, frames).ok, false);
  // tamper the frame hash -> not the hash of the named frame
  const badHash = { ...ev, frame: { ...ev.frame, hash: 'c'.repeat(64) } };
  assert.equal(verifyEvidence(badHash, segments, frames).ok, false);
  // a quote whose timestamp is wrong -> not a real line at that time
  const badTime = makeEvidence(clip, { ...segments[1], start: 99 }, frames[1], 'local');
  assert.equal(verifyEvidence(badTime, segments, frames).ok, false);
});

test('shapeWhy rejects a malformed record; a refused crossing on a bad hash', async () => {
  const ev = makeEvidence(clip, segments[0], frames[0], 'local');
  const sealed = await seal(ev.record, digestHex);
  const { provenance, ...missing } = sealed; // drop a field
  assert.ok(shapeWhy(missing));
  assert.equal(crossOneWay(sealed, 'f'.repeat(64)).held_as, 'refused'); // wrong hash is refused
});

test('makeEvidence + identityText are exact (kill the record-construction mutants)', () => {
  const ev = makeEvidence({ label: 'clip', source: 's.webm' }, { id: 0, start: 65, end: 67, text: 'A line.' }, { index: 2, timestamp_seconds: 65, hash: 'ab12' }, 'captions');
  assert.deepEqual(ev.record.claim, { s: 'clip @ 01:05', p: 'spoken line', o: 'A line.' });
  assert.equal(ev.record.status, 'provisional');
  assert.equal(ev.record.confidence, 0);
  assert.equal(identityText(ev.record), '{"s":"clip @ 01:05","p":"spoken line","o":"a line.","provenance":"FallVision captions transcript of s.webm; frame 2 sha256 ab12","check_method":"Replay s.webm at 01:05–01:07 and read or hear the line; the frame shown at 01:05 hashes (sha256) to ab12"}');
});

test('shapeWhy names each way a record is malformed (kill the shape guard mutants)', async () => {
  const digestHex = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
  const good = await seal(makeEvidence(clip, segments[0], frames[0], 'local').record, digestHex);
  assert.equal(shapeWhy(good), null);
  assert.equal(shapeWhy(null), 'the record must be an object');
  assert.equal(shapeWhy([1, 2]), 'the record must be an object');
  assert.ok(shapeWhy({ ...good, extra: 1 })); // seven fields
  assert.ok(shapeWhy({ ...good, claim: { s: 'a', p: 'b' } })); // claim missing o
  assert.ok(shapeWhy({ ...good, status: 'bogus' }));
  assert.ok(shapeWhy({ ...good, confidence: 2 }));
  assert.ok(shapeWhy({ ...good, sha256: 'xyz' }));
  assert.ok(shapeWhy({ ...good, provenance: '' }));
});

test('shapeWhy boundaries: confidence exactly 1 ok, text exactly 2000 ok, 2001 rejected, null claim named (kill <= / || mutants)', async () => {
  const digestHex = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
  const good = await seal(makeEvidence(clip, segments[0], frames[0], 'local').record, digestHex);
  assert.equal(shapeWhy({ ...good, confidence: 1 }), null); // confidence == 1 is in range
  assert.equal(shapeWhy({ ...good, provenance: 'a'.repeat(2000) }), null); // length == 2000 ok
  assert.ok(shapeWhy({ ...good, provenance: 'a'.repeat(2001) })); // 2001 too long
  assert.ok(shapeWhy({ ...good, claim: null })); // a null claim is named, not thrown on
});

test('makeEvidence subject falls back source → "video", and a null field is empty not "undefined" (kill the || and str mutants)', () => {
  assert.match(makeEvidence({ source: 's.webm' }, { id: 0, start: 0, end: 1, text: 'x' }, { index: 0, timestamp_seconds: 0, hash: 'h' }, 'b').record.claim.s, /^s\.webm @ /);
  assert.match(makeEvidence({}, { id: 0, start: 0, end: 1, text: 'x' }, { index: 0, timestamp_seconds: 0, hash: 'h' }, 'b').record.claim.s, /^video @ /);
  assert.equal(makeEvidence({ label: 'c', source: 's' }, { id: 0, start: 0, end: 1 }, { index: 0, timestamp_seconds: 0, hash: 'h' }, 'b').record.claim.o, ''); // missing text -> '' not 'undefined'
});

test('buildRecord keeps a real confidence (number or numeric string); makeEvidence carries the segment confidence (kill the conf ternary / || mutants)', () => {
  assert.equal(buildRecord({ s: 'a', p: 'b', o: 'c', provenance: 'p', check_method: 'm', confidence: 0.5 }).confidence, 0.5);
  assert.equal(buildRecord({ s: 'a', p: 'b', o: 'c', provenance: 'p', check_method: 'm', confidence: '0.5' }).confidence, 0.5);
  const ev = makeEvidence({ label: 'c', source: 's' }, { id: 0, start: 0, end: 1, text: 'x', confidence: 0.5 }, { index: 0, timestamp_seconds: 0, hash: 'h' }, 'b');
  assert.equal(ev.record.confidence, 0.5);
});

test('shapeWhy names an array claim and a wrong-arity claim (kill the line-73 || guards)', async () => {
  const digestHex = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
  const good = await seal(makeEvidence(clip, segments[0], frames[0], 'local').record, digestHex);
  assert.ok(shapeWhy({ ...good, claim: [1, 2, 3] })); // an array is not a claim
  assert.ok(shapeWhy({ ...good, claim: { s: 'a', p: 'b', o: 'c', x: 'd' } })); // four keys
  assert.ok(shapeWhy({ ...good, claim: { s: 'a', p: 'b', o: '' } })); // empty object field
});

test('verifyEvidence needs the frame hash in BOTH provenance and check_method (kill the frameReal && mutants)', () => {
  const ev = makeEvidence(clip, segments[1], frames[1], 'local');
  const ok = verifyEvidence(ev, segments, frames);
  assert.equal(ok.ok, true, ok.why);
  const noProv = { ...ev, record: { ...ev.record, provenance: 'no hash here' } };
  assert.equal(verifyEvidence(noProv, segments, frames).ok, false);
  const noCheck = { ...ev, record: { ...ev.record, check_method: 'no hash here either' } };
  assert.equal(verifyEvidence(noCheck, segments, frames).ok, false);
  const noHash = { ...ev, frame: { ...ev.frame, hash: '' } };
  assert.equal(verifyEvidence(noHash, segments, frames).ok, false);
});

test('crossOneWay why distinguishes a proposal from a self-promoting record (kill the === mutant)', async () => {
  const digestHex = (s) => createHash('sha256').update(Buffer.from(s, 'utf8')).digest('hex');
  const good = await seal(makeEvidence(clip, segments[0], frames[0], 'local').record, digestHex);
  assert.match(crossOneWay(good, good.sha256).why, /arrived as a proposal/);
  assert.match(crossOneWay({ ...good, status: 'retained' }, good.sha256).why, /cannot promote itself/);
});

test('total: hostile input never throws', () => {
  assert.doesNotThrow(() => makeEvidence(null, null, null));
  assert.doesNotThrow(() => shapeWhy(null));
  assert.doesNotThrow(() => verifyEvidence(null, null, null));
  assert.doesNotThrow(() => identityText(undefined));
});
