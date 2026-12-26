// app.js — the FallVision page. The kernels above are this build's gated code + the estate organs, inlined byte for
// byte; the house kit draws the hero. Two things run here: the CLAIMS surface (receipts, the claim stack, re-judge),
// every number read from data/run.json by src/claims.mjs; and the WATCH glass — the live product. On the edge lane the
// glass decodes the video, cuts frames, shapes the transcript, grounds an answer and seals evidence entirely in your
// browser: no request leaves this origin. Nothing is faked: a value no run has measured reads "sealing now".
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const getJSON = async (p) => { try { const r = await fetch(p); return r.ok ? await r.json() : null; } catch { return null; } };
const getText = async (p) => { try { const r = await fetch(p); return r.ok ? await r.text() : null; } catch { return null; } };
const SEALING = '<span class="tag gd">sealing now</span>';
const S = { run: null, verdicts: [], crystal: null };

// ---- WebCrypto digest, injected into the evidence kernel (the browser half of the seam hash) ----
async function sha256hex(bytes) {
  const d = await crypto.subtle.digest('SHA-256', bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}
const digestHexStr = async (s) => sha256hex(new TextEncoder().encode(s));

// ======================================================================= CLAIMS surface
function renderClaims() {
  S.verdicts = CLAIMS.verdicts(S.run);
  const rc = CLAIMS.receipts(S.run);
  $('receipts').innerHTML = rc.length
    ? rc.map((r) => `<div class="stat reveal"><div class="n"><span class="was">${esc(r.was)}</span><span class="arrow">→</span><span class="now">${esc(r.now)}</span></div><div class="lab">${esc(r.label)}</div><a class="src" href="${esc(r.src || 'data/run.json')}">receipt ↗</a></div>`).join('')
    : `<div class="stat reveal"><div class="n"><span class="wait">—</span></div><div class="lab">The first sealed run. ${SEALING}</div></div>`;
  $('claimStack').innerHTML = S.verdicts.map((v) => `<div class="srow ${v.pass === false ? 'red' : v.pass === null ? 'gold' : ''}"><div class="d">${v.id}</div><div class="nm"><b>${esc(v.name)}</b><span>${esc(v.result)}</span>${v.pass === true ? '<span class="tag cy">pass</span>' : v.pass === false ? '<span class="tag rd">fail · kept</span>' : SEALING}</div></div>`).join('');
  const n = (p) => S.verdicts.filter((v) => v.pass === p).length;
  $('facet').innerHTML = S.run ? `${n(true)} claims passed · ${n(false)} failed and kept · point at a face` : 'Sealing now · the gold faces are its claims';
  if (S.crystal) S.crystal.setFaces(Array.from({ length: 32 }, (_, i) => (S.verdicts[i] ? (S.verdicts[i].pass === true ? 1 : S.verdicts[i].pass === false ? 3 : 2) : 0)));
}
function rejudge() {
  const again = CLAIMS.verdicts(S.run);
  $('rejudgeOut').innerHTML = S.run ? `<span class="pass">Judged again here.</span> ${again.map((v) => `${v.id} ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL' : 'pending'}`).join(', ')}` : 'There is no recorded run yet: every claim is pending.';
}

// ======================================================================= WATCH glass (the product)
const W = { lane: 'edge', videoURL: null, revoke: null, source: 'the sample clip', segments: [], frames: [], evidence: [], index: null, items: [], topics: ['transcript'], backend: 'captions' };
const RES = 320; // frame width on the page (the native skill defaults to 512; kept smaller here to stay light)
const status = (m) => { const e = $('watchStatus'); if (e) e.textContent = m; };

// A short clip FallVision builds in your browser (public domain by construction): distinct colour scenes, some held,
// so the real dedup + ordering kernels have something to do. Returns a Blob (webm) decodable by a <video>.
async function buildSampleClip() {
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 180;
  const ctx = cv.getContext('2d');
  const stream = cv.captureStream(12);
  const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  const scenes = [['#0a3b5c', 'FallVision'], ['#0a3b5c', 'FallVision'], ['#7a1f2b', 'A red title card'], ['#17604a', 'A green field'], ['#17604a', 'A green field'], ['#5b3a7a', 'A violet close'], ['#b4802a', 'The end card']];
  const done = new Promise((res) => { rec.onstop = () => res(new Blob(chunks, { type: 'video/webm' })); });
  rec.start();
  for (const [bg, label] of scenes) {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 320, 180);
    ctx.fillStyle = '#fff'; ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, 160, 96);
    await new Promise((r) => setTimeout(r, 500)); // ~0.5s a scene, two scenes held (duplicates)
  }
  rec.stop();
  return done;
}

function loadVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video');
    v.className = 'hidden'; v.muted = true; v.playsInline = true; v.preload = 'auto';
    // only a cross-origin remote video needs CORS mode; a blob/same-origin source must NOT set it or Chrome refuses it
    try { const u = new URL(url, location.href); if ((u.protocol === 'http:' || u.protocol === 'https:') && u.origin !== location.origin) v.crossOrigin = 'anonymous'; } catch { /* blob: */ }
    v.onloadedmetadata = () => resolve(v);
    v.onerror = () => reject(new Error('the video could not be loaded (format, or a cross-origin block)'));
    v.src = url; document.body.appendChild(v);
  });
}
const seek = (v, t) => new Promise((res) => { let done = false; const h = () => { if (done) return; done = true; v.removeEventListener('seeked', h); res(); }; v.addEventListener('seeked', h); v.currentTime = Math.min(t, Math.max(0, (v.duration || 0) - 0.01)); setTimeout(h, 2000); });

// Cut candidate frames from a loaded <video>: uniform sampling to the detail budget. Each carries the sha256 of its
// JPEG bytes (the evidence frame hash) and a 16x16 RGB thumbnail (for the dedup kernel and the twelve-faces fold). No
// dedup here — the kernel does that next — so the fixture can keep the raw candidates and re-derive dedup off-browser.
async function extractCandidates(v, detail) {
  const duration = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
  const cap = detail === 'efficient' ? 50 : detail === 'transcript' ? 0 : 100;
  if (cap === 0 || !(duration > 0)) return { cands: [], thumbs: [], duration };
  const [, target] = TIMESTAMPS.autoFps(duration, cap);
  const n = Math.max(1, Math.min(cap, target));
  const w = RES, h = Math.max(2, Math.round((v.videoHeight / v.videoWidth) * w) || 180);
  const full = document.createElement('canvas'); full.width = w; full.height = h; const fctx = full.getContext('2d');
  const tc = document.createElement('canvas'); tc.width = DEDUP.DEDUP_THUMB; tc.height = DEDUP.DEDUP_THUMB; const tctx = tc.getContext('2d');
  const cands = [], thumbs = [];
  for (let i = 0; i < n; i++) {
    const t = (duration * i) / n;
    await seek(v, t);
    fctx.drawImage(v, 0, 0, w, h);
    tctx.drawImage(v, 0, 0, DEDUP.DEDUP_THUMB, DEDUP.DEDUP_THUMB);
    const thumbRGBA = tctx.getImageData(0, 0, DEDUP.DEDUP_THUMB, DEDUP.DEDUP_THUMB).data;
    const thumb = new Uint8Array(DEDUP.DEDUP_THUMB * DEDUP.DEDUP_THUMB * 3);
    for (let p = 0, q = 0; p < thumbRGBA.length; p += 4) { thumb[q++] = thumbRGBA[p]; thumb[q++] = thumbRGBA[p + 1]; thumb[q++] = thumbRGBA[p + 2]; }
    const dataURL = full.toDataURL('image/jpeg', 0.7);
    const bytes = Uint8Array.from(atob(dataURL.split(',')[1]), (c) => c.charCodeAt(0));
    const hash = await sha256hex(bytes);
    const face = FRAMEFACE.frameFace(thumb);
    cands.push({ index: i, timestamp_seconds: Math.round(t * 1e6) / 1e6, hash, face: face ? face.face.toString(16) : '', dataURL, thumbB64: btoa(String.fromCharCode(...thumb)) });
    thumbs.push(thumb);
  }
  return { cands, thumbs, duration };
}

// extractFrames: candidates, then the dedup kernel. Returns the kept frames and the F1 facts.
async function extractFrames(v, detail) {
  const { cands, thumbs } = await extractCandidates(v, detail);
  if (!cands.length) return { kept: [], candidates: 0, dropped: 0, ordered: true, noNearDuplicates: true };
  const { survivors, dropped } = DEDUP.dedupeByDeltas(cands, thumbs, DEDUP.DEDUP_THRESHOLD);
  const keptThumbs = survivors.map((s) => thumbs[cands.findIndex((c) => c.hash === s.hash)]).filter(Boolean);
  return { kept: survivors, candidates: cands.length, dropped, ordered: DEDUP.framesOrdered(survivors), noNearDuplicates: DEDUP.noNearDuplicates(keptThumbs, DEDUP.DEDUP_THRESHOLD) };
}

// Parse a caption/transcript the user (or the fixture) supplies: WebVTT/SRT text, or a WhisperX-style {segments:[...]}.
function shapeTranscript(text) {
  const t = String(text || '').trim();
  if (!t) return [];
  if (t[0] === '{') { const n = TRANSCRIPT.normalizeSegments(JSON.parse(t)); return n.ok ? n.segments : []; }
  // SRT -> VTT-ish: commas to dots already handled by secondsFromStamp; parseVttText tolerates both
  const vtt = /^WEBVTT/.test(t) ? t : 'WEBVTT\n\n' + t.replace(/^\d+\s*$/gm, '');
  return TRANSCRIPT.parseVttText(vtt);
}

async function buildEvidence(segments, frames, backend, clip) {
  const out = [];
  for (const seg of segments) {
    // the frame shown at this line: the nearest kept frame at or before the line's start
    let frame = frames[0] || { index: null, timestamp_seconds: 0, hash: '' };
    for (const f of frames) if (f.timestamp_seconds <= seg.start + 1e-6) frame = f;
    const ev = EVIDENCE.makeEvidence(clip, seg, frame, backend);
    ev.record = await EVIDENCE.seal(ev.record, digestHexStr);
    ev.shapeOk = EVIDENCE.shapeWhy(ev.record) === null;
    ev.verified = EVIDENCE.verifyEvidence(ev, segments, frames).ok;
    const cross = EVIDENCE.crossOneWay(ev.record, ev.record.sha256);
    ev.crossed = { match: cross.match, held_as: cross.held_as, record_sha256: ev.record.sha256 };
    out.push(ev);
  }
  return out;
}

function renderFrames(frames) {
  $('framesMeta').textContent = `${frames.length} kept`;
  $('frames').innerHTML = frames.map((f) => `<figure><img src="${f.dataURL}" alt="frame at ${TIMESTAMPS.formatTime(f.timestamp_seconds)}" loading="lazy"><figcaption>t=${TIMESTAMPS.formatTime(f.timestamp_seconds)} · ${esc(f.hash.slice(0, 10))}…</figcaption></figure>`).join('') || '<p class="muted">No frames (transcript-only detail).</p>';
}
function renderTranscript(segments) {
  $('tscriptMeta').textContent = `${segments.length} segment${segments.length === 1 ? '' : 's'} · via ${esc(W.backend)}`;
  $('tscript').textContent = TRANSCRIPT.formatTranscript(segments) || '(no transcript loaded)';
}
function renderEvidence(evidence) {
  $('evMeta').textContent = `${evidence.length} line${evidence.length === 1 ? '' : 's'}`;
  $('evidence').innerHTML = evidence.map((e) => `<div class="line"><div class="q">“${esc(e.record.claim.o)}” <span class="muted">@ ${esc(TIMESTAMPS.formatTime(e.seg.start))}</span></div><div class="m">frame ${esc(String(e.frame.index))} sha256 ${esc((e.frame.hash || '').slice(0, 16))}… · record ${esc((e.record.sha256 || '').slice(0, 16))}… · <span class="${e.crossed.match ? 'ok' : 'no'}">${e.crossed.match ? 'crossed · held ' + esc(e.crossed.held_as) : 'refused'}</span> · <span class="${e.verified ? 'ok' : 'no'}">${e.verified ? 'verified' : 'unverified'}</span></div></div>`).join('') || '<p class="muted">No transcript, no evidence lines.</p>';
}
function ask() {
  const q = $('question').value.trim();
  if (!q) return;
  if (!W.index) { $('qa').innerHTML = '<p class="muted">Watch a video first.</p>'; return; }
  const res = WEAVE.recall(W.index, W.items, W.topics, q);
  const v = WEAVE.verdict(res, W.items, q);
  const cls = res.refused ? 'ans ref' : 'ans';
  const tag = res.refused ? '<span class="tag gd">refused — no support</span>' : (v.quotesOk && v.inNamedNote ? '<span class="tag cy">quoted · grounded</span>' : '<span class="tag rd">check</span>');
  const answer = res.answer.replace(/^From your notes,/, 'From the transcript,').replace(/in my memory/, 'in this transcript');
  $('qa').innerHTML = `<div class="${cls}"><div class="q"><b>${esc(q)}</b></div><div>${esc(answer)}</div><div class="muted" style="margin-top:6px">${tag}</div></div>` + $('qa').innerHTML;
}

function buildBundle() {
  const bundle = {
    v: 'fallvision-bundle/1', made: new Date().toISOString(), source: W.source, backend: W.backend,
    frames: W.frames.map((f) => ({ index: f.index, timestamp_seconds: f.timestamp_seconds, sha256: f.hash, face: f.face, image: f.dataURL })),
    transcript: W.segments, transcript_text: TRANSCRIPT.formatTranscript(W.segments),
    evidence: W.evidence.map((e) => ({ record: e.record, frame: e.frame, seg: e.seg, crossed: e.crossed, verified: e.verified })),
    note: 'Each evidence record is a seam/1 line; its sha256 is recomputed and crossed by assertion-store\'s far end. Edge lane: made entirely on this machine.',
  };
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'fallvision-bundle.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  $('bundleNote').textContent = `${W.frames.length} frames · ${W.segments.length} transcript lines · ${W.evidence.length} sealed lines`;
}

async function runWatch() {
  try {
    $('runWatch').disabled = true;
    if (W.lane === 'gemini') { status('The Gemini lane sends the video to Google and needs your key — turn it on in the lane row. Staying on the edge lane keeps it on your machine.'); $('runWatch').disabled = false; return; }
    if (!W.videoURL) { status('Pick the sample clip or drop a video first.'); $('runWatch').disabled = false; return; }
    status('Decoding the video on your machine…');
    const v = await loadVideo(W.videoURL);
    const detail = $('detail').value;
    const clip = { label: W.source, source: W.source };
    status('Cutting frames with a canvas and de-duplicating…');
    const fr = await extractFrames(v, detail);
    W.frames = fr.kept;
    renderFrames(W.frames);
    // transcript
    status('Shaping the transcript…');
    let segments = [];
    if ($('tsource').value === 'whisper') {
      const r = await transcribeInBrowser(v).catch((e) => ({ error: e.message }));
      if (r && r.segments) { segments = r.segments; W.backend = 'in-browser whisper'; }
      else { W.backend = 'captions'; segments = W.pendingCaptions || []; status((r && r.error ? r.error + ' ' : '') + 'In-browser Whisper is not bundled; using the caption file.'); }
    } else {
      W.backend = 'captions'; segments = W.pendingCaptions || [];
    }
    W.segments = segments;
    renderTranscript(segments);
    // grounded recall index
    W.items = segments.map((s, i) => ({ id: s.id != null ? s.id : i, topic: 0, text: s.text }));
    W.index = WEAVE.buildIndex(W.items);
    // evidence
    status('Sealing evidence lines and crossing them into the record…');
    W.evidence = await buildEvidence(segments, W.frames, W.backend, clip);
    renderEvidence(W.evidence);
    try { v.remove(); } catch { /* ignore */ }
    $('watchOut').hidden = false;
    status(`Done, on your machine: ${W.frames.length} frames, ${segments.length} transcript lines, ${W.evidence.length} sealed evidence lines. Ask the video a question, or download the bundle.`);
    window.__fallvision.lastRun = { source: W.source, backend: W.backend, frames: fr, segments, evidence: W.evidence };
  } catch (e) {
    status('Could not watch this video: ' + (e && e.message ? e.message : String(e)));
  } finally {
    $('runWatch').disabled = false;
  }
}

// In-browser Whisper (optional, same-origin weights). Lazily imports a vendored transformers build if present; else
// reports it is not bundled so the caption lane is used. Kept defensive: it never reaches a CDN.
async function transcribeInBrowser(v) {
  let mod;
  try { mod = await import('../vendor/whisper/transformers.min.js'); } catch { return { error: '' }; }
  if (!mod || !mod.pipeline) return { error: '' };
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const res = await fetch(W.videoURL); const buf = await res.arrayBuffer();
  const audio = await ctx.decodeAudioData(buf.slice(0));
  const asr = await mod.pipeline('automatic-speech-recognition', 'vendor/whisper/model', { local_files_only: true });
  const out = await asr(audio.getChannelData(0), { return_timestamps: true, sampling_rate: audio.sampleRate });
  const segs = (out.chunks || []).map((c, i) => ({ id: i, start: c.timestamp[0] || 0, end: c.timestamp[1] || c.timestamp[0] || 0, text: String(c.text || '').trim() })).filter((s) => s.text);
  return { segments: segs };
}

function useURL(url, label, ownsBlob) {
  if (W.revoke && W.revoke !== url) { try { URL.revokeObjectURL(W.revoke); } catch { /* ignore */ } }
  W.revoke = ownsBlob ? url : null;
  W.videoURL = url; W.source = label; $('runWatch').disabled = false;
  status(`Loaded ${label}. Choose a transcript source and press "Watch it".`);
}
function useFile(file) { useURL(URL.createObjectURL(file), file.name, true); }
async function useFixture() {
  status('Building a short sample clip in your browser…');
  try {
    const blob = await buildSampleClip();
    W.sampleBlob = blob;
    const vtt = await getText('data/fixture/clip.vtt');
    W.pendingCaptions = shapeTranscript(vtt || '');
    useURL(URL.createObjectURL(blob), 'the sample clip', true);
    status(`Sample clip ready (${(blob.size / 1024).toFixed(0)} KB), with ${W.pendingCaptions.length} caption lines. Press "Watch it".`);
  } catch (e) { status('Could not build the sample clip here: ' + (e.message || e)); }
}

function wireWatch() {
  document.querySelectorAll('input[name=lane]').forEach((r) => r.addEventListener('change', () => {
    W.lane = document.querySelector('input[name=lane]:checked').value;
    $('geminiPill').className = 'pill ' + (W.lane === 'gemini' ? 'on' : 'off');
    $('geminiPill').textContent = W.lane === 'gemini' ? 'on — sends to Google' : 'off';
  }));
  $('pickFile').addEventListener('click', () => $('videoFile').click());
  $('videoFile').addEventListener('change', (e) => { if (e.target.files[0]) useFile(e.target.files[0]); });
  const drop = $('drop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('hot'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('hot'); }));
  drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) useFile(f); });
  $('videoUrl').addEventListener('change', (e) => { const u = e.target.value.trim(); if (u) { W.pendingCaptions = W.pendingCaptions || []; useURL(u, u, false); } });
  $('useFixture').addEventListener('click', useFixture);
  $('runWatch').addEventListener('click', runWatch);
  $('ask').addEventListener('click', ask);
  $('download').addEventListener('click', buildBundle);
}

// ======================================================================= boot
const ready = (async () => {
  const published = await getJSON('data/published.json');
  S.run = published && published.run ? await getJSON('data/run.json') : null;
  renderClaims();
  $('rejudge').addEventListener('click', rejudge);
  if (typeof CRYSTAL !== 'undefined' && CRYSTAL.mount) {
    S.crystal = CRYSTAL.mount($('crystal'), { energy: 0.9 });
    if (S.crystal) { renderClaims(); S.crystal.onHover((i) => { const v = S.verdicts[i]; if (v) $('facet').innerHTML = `<b>${v.id} ${esc(v.name)}</b> · ${v.pass === true ? 'pass' : v.pass === false ? 'FAIL, kept' : 'sealing now'} · ${esc(v.result)}`; }); if (typeof HOUSE !== 'undefined') HOUSE.bindScroll(S.crystal, 0.9); }
  }
  if (typeof document.getElementById === 'function' && $('runWatch')) wireWatch();
  if (typeof HOUSE !== 'undefined') { HOUSE.reveal(document); HOUSE.light(document); }
})();
// makeFixture() — for the sealed walk: build the sample clip, cut candidate frames, load the caption track, and hand
// back everything the off-browser measurement needs (candidates with thumbnails + the clip bytes). Also returns a live
// check (frames kept, evidence crossed, a supported + an unsupported answer) so the walk proves the page really works.
async function makeFixture() {
  const blob = await buildSampleClip();
  const clipB64 = btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer())));
  const url = URL.createObjectURL(blob);
  const v = await loadVideo(url);
  const { cands, duration } = await extractCandidates(v, 'balanced');
  const vtt = await getText('data/fixture/clip.vtt');
  const segments = shapeTranscript(vtt || '').map((s, i) => ({ id: i, start: s.start, end: s.end, text: s.text }));
  // a live check: full pipeline on this clip
  const fr = await extractFrames(v, 'balanced');
  const items = segments.map((s) => ({ id: s.id, topic: 0, text: s.text }));
  const idx = WEAVE.buildIndex(items);
  const ev = await buildEvidence(segments, fr.kept, 'captions', { label: 'the sample clip', source: 'the sample clip' });
  const sup = WEAVE.recall(idx, items, ['transcript'], 'what fills the middle of the sequence?');
  const uns = WEAVE.recall(idx, items, ['transcript'], 'what is the stock price of the company?');
  try { v.remove(); URL.revokeObjectURL(url); } catch { /* ignore */ }
  return {
    clip: { label: 'the sample clip', source: 'the sample clip', duration_seconds: duration, size_bytes: blob.size },
    candidates: cands.map((c) => ({ index: c.index, timestamp_seconds: c.timestamp_seconds, hash: c.hash, thumbB64: c.thumbB64 })),
    clipB64,
    live: { candidates: cands.length, kept: fr.kept.length, ordered: fr.ordered, noNearDuplicates: fr.noNearDuplicates, evidence: ev.length, allCrossed: ev.every((e) => e.crossed.match && e.crossed.held_as === 'provisional'), allVerified: ev.every((e) => e.verified), supportedRefused: sup.refused, unsupportedRefused: uns.refused },
  };
}

// runFromClipUrl(clipUrl, vttUrl) — the whole edge pipeline on a video already on disk (no MediaRecorder): fetch the
// clip same-origin, cut frames, load captions, ground a supported + an unsupported question, seal evidence. The walk
// calls this headless to prove the page works AND that nothing crosses this origin. Returns a plain-data summary.
async function runFromClipUrl(clipUrl, vttUrl) {
  const res = await fetch(clipUrl); const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const v = await loadVideo(url);
  const fr = await extractFrames(v, 'balanced');
  const vtt = await getText(vttUrl || 'data/fixture/clip.vtt');
  const segments = shapeTranscript(vtt || '').map((s, i) => ({ id: i, start: s.start, end: s.end, text: s.text }));
  const items = segments.map((s) => ({ id: s.id, topic: 0, text: s.text }));
  const idx = WEAVE.buildIndex(items);
  const ev = await buildEvidence(segments, fr.kept, 'captions', { label: 'the sample clip', source: clipUrl });
  const sup = WEAVE.recall(idx, items, ['transcript'], 'what fills the middle of the sequence?');
  const uns = WEAVE.recall(idx, items, ['transcript'], 'what is the stock price of the company?');
  try { v.remove(); URL.revokeObjectURL(url); } catch { /* ignore */ }
  return { candidates: fr.candidates, kept: fr.kept.length, ordered: fr.ordered, noNearDuplicates: fr.noNearDuplicates, segments: segments.length, evidence: ev.length, allCrossed: ev.every((e) => e.crossed.match && e.crossed.held_as === 'provisional'), allVerified: ev.every((e) => e.verified), supportedRefused: sup.refused, unsupportedRefused: uns.refused };
}

window.__fallvision = { runWatch, buildSampleClip, extractFrames, extractCandidates, makeFixture, runFromClipUrl, loadVideo, shapeTranscript, buildEvidence, W, lastRun: null, sha256hex, digestHexStr };
window.__build = { ready, S, render: renderClaims, rejudge };
