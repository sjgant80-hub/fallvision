# FallVision: the claims, registered before the sealed run

This file is committed, with the seal (`SEAL.json`), **before** the run is made. The verdicts are worked out by
`src/claims.mjs` from the recorded run (`data/run.json`, `data/walk.json`, `data/gates.json`) and the bars in that file
are the bars below. A claim that fails stays on the page, failed, in red. No bar is moved after the run. The glass on
the live page re-runs the real kernels in your browser, so you watch each number re-derive.

## What FallVision is

The MIT "Watch" skill (`bradautomates/claude-video`), eaten in place and given the estate's senses: a watched video
becomes timestamped frames + a transcript, then **sealed evidence** — a verbatim transcript line, its timestamp and a
hash of the frame — that crosses into the shared record exactly as a document's evidence does. Grounded recall quotes
the video or refuses. It runs on the viewer's own machine; the cloud lane is off by default.

## The claims

**F1 · Frames in time order, none duplicated.** The kept frames are strictly non-decreasing in time and no two
survivors are near-identical (16×16 RGB mean per-channel difference above the dedup threshold of 2.0).

**F2 · Every evidence line is real.** Each sealed line quotes a real transcript line at a real timestamp with the hash
of the real frame shown there; it is one valid `seam/1` record and it crosses the record's one-way guard, held
`provisional` (a sender cannot promote itself) — the same far end the assertion store runs.

**F3 · No support, no answer.** Every question the transcript cannot support is refused, not answered, and nothing is
invented; supported questions are answered with a cited, verbatim quote of the transcript. Recall is extractive, so on
a heavy paraphrase it refuses rather than guess — a cautious refusal, never an invention.

**F4 · Nothing leaves with the cloud lane off.** On the live walk with the edge (offline) lane, the page makes zero
requests to another origin and zero carrying the video; a phone-home control is caught.

**F5 · The kernels are proven.** Every planted bug in the pure kernels (frame pick, dedup, timestamping, transcript
shape, evidence) is caught by the mutation gate — or baselined with a written reason — and no kernel throws on hostile
input (fuzz). I/O is injected, so a gated kernel holds no ffmpeg or network call.

**F6 · The upstream sense still runs.** The eaten Watch skill (`skills/watch/`) is byte-identical to upstream, and its
whole test suite runs green on GitHub's Linux/macOS/Windows × Python matrix (which installs ffmpeg and yt-dlp).

**F7 · The store is smaller, and comes back whole.** The transcript store in LIGHT and the frames folded through
twelve-faces (12 bytes a frame) are smaller than raw, and both come back byte-for-byte.

## What is not claimed

One sealed run on one short clip is one sealed run; it says nothing about other videos. The grounded answer is
extractive — it quotes the transcript or refuses — so it will refuse a question whose wording drifts far from the
line that answers it (a cautious refusal, counted honestly in F3, never an invention). The edge transcript is a public
third-party Whisper model (downloaded once, then offline) or a transcript you loaded; the Gemini lane is your own key
and sends the video to Google when you turn it on. Frames are visual evidence; a transcript-only pass is not.
