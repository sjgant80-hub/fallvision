**Live: https://sjgant80-hub.github.io/fallvision/**

# FallVision — eyes and ears for video

Drop a video — a URL or your own file — and, **on your own machine**, get back timestamped
frames, a transcript, and a grounded answer to a question you ask of it, then download the
bundle. A watched video becomes **sealed evidence** — a quoted transcript line, its timestamp
and a hash of the frame — that crosses into the estate's shared record exactly as a document's
evidence does. Offline by default; the cloud lane is bring-your-own-key and off.

This is the MIT **"Watch" skill** ([`bradautomates/claude-video`](https://github.com/bradautomates/claude-video))
**eaten in place** and given the estate's senses. The skill is kept byte-for-byte under
[`skills/watch/`](skills/watch/) with its 16 test files and its Claude Code / Codex plugin
manifests; FallVision wraps it, it does not rewrite it.

## The two faces

- **The live page** (the link above) — a house-standard sovereign PWA. Drop a video; frames are
  cut in your browser with a canvas, the transcript comes from captions / a WhisperX file / an
  in-browser Whisper pass, the answer is grounded (quote or refuse), each spoken line is sealed
  as evidence, and you download the bundle. Nothing leaves your origin on the edge lane.
- **The Watch skill / plugin** — its native form. Install the plugin and run
  `/watch <url-or-file> --question "…"`. The edge engine extracts frames with ffmpeg and the
  transcript with local WhisperX, on your machine; a Gemini key switches on the cloud engine.

## The sealed run (what the page proves)

One short clip, in a browser, every number re-derived there and on GitHub's runners:

| | |
| --- | --- |
| **Frames** | cut, then de-duplicated, in time order (F1) |
| **Evidence** | every line a verbatim quote at a real timestamp with a real frame hash, crossed into the record and held *provisional* — assertion-store's own far end recomputes the hash (F2) |
| **Grounding** | unsupported questions refused, nothing invented; supported questions answered with a cited quote (F3) |
| **Offline** | with the cloud lane off, the live walk makes **0** requests to another origin; a phone-home control is caught (F4) |
| **Kernels** | every planted bug caught, no kernel throws on hostile input (F5) |
| **Upstream** | the eaten Watch skill byte-identical to upstream; its suite green on CI (F6) |

The claims and their bars are registered in [`CLAIMS.md`](CLAIMS.md) and sealed before the run.
A failed claim stays on the page, in red.

## Run it yourself

```
node --test test/*.test.mjs                 # the kernels + the page + the genome
node scripts/vendor.mjs --check             # the estate organs are byte-for-byte as pinned
node scripts/seal.mjs --check               # nothing sealed has changed
node scripts/measure.mjs                     # re-derive data/run.json from the committed fixture
node scripts/walk.mjs --url <url> --control  # the live egress walk (headless Chrome)
python -m pytest -q                          # the eaten Watch skill's own tests (needs ffmpeg)
```

## Credits

Powered by the Konomi architecture, created by Thomas Frumkin.
DSI (Distributed Synthetic Intelligence) and GEP by Gary W. Floyd, Lumiea Systems Research
Division — ThunderStruck Service LLC.

Eats [`bradautomates/claude-video`](https://github.com/bradautomates/claude-video) (© Bradley
Bonanno, MIT). Built by Kar, for Simon Gant. Supplied by
[AI Native Solutions](https://www.ai-nativesolutions.com). MIT licence — see [LICENSE](LICENSE)
and [NOTICE](NOTICE).
