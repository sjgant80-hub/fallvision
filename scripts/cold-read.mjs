// cold-read.mjs — the sovereign buyer walk. Before the last push, a cold buyer (the estate's local 7B, qwen2.5:7b via
// Ollama — a public third-party model) is shown ONLY the page's words and asked what a prospective client asks. If it
// can answer each question from the page alone, the page explains itself. No frontier model, no key, nothing leaves the
// machine. Writes data/cold-read.json. This is a reading check, not a claim the gate rules on.
//   node scripts/cold-read.mjs [--model qwen2.5:7b] [--url http://localhost:11434]
import { readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
const MODEL = opt('--model', 'qwen2.5:7b');
const OLLAMA = opt('--url', 'http://localhost:11434');

const html = readFileSync('index.html', 'utf8');
const body = html.slice(html.indexOf('<body>'), html.indexOf('<script type="module">'));
const prose = body.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

const PERSONAS = [
  { who: 'a litigator', q: 'In one sentence, what does FallVision do, and how does it turn a video into evidence?' },
  { who: 'a first-time user', q: 'How do I use it, step by step, from dropping a video to downloading the result?' },
  { who: 'a CISO', q: 'On the default edge lane, does my video leave my machine? What proves it?' },
  { who: 'a CFO', q: 'What does FallVision cost to run, and what do I own?' },
  { who: 'an engineer', q: 'Which part is eaten from an existing open-source project, and which estate organs does it reuse?' },
];

async function ask(q) {
  const prompt = `You are ${q.who} reading a product page. Answer ONLY from the page text below; if the page does not say, reply "the page does not say". Be brief.\n\n=== PAGE ===\n${prose.slice(0, 12000)}\n=== END ===\n\nQuestion: ${q.q}\nAnswer:`;
  const r = await fetch(`${OLLAMA}/api/generate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: MODEL, prompt, stream: false, options: { temperature: 0 } }) });
  if (!r.ok) throw new Error(`Ollama ${r.status}`);
  return (await r.json()).response.trim();
}

const results = [];
for (const p of PERSONAS) {
  const answer = await ask(p);
  const answered = answer.length > 0 && !/^the page does not say/i.test(answer);
  results.push({ who: p.who, question: p.q, answer, answered });
  console.log(`[${p.who}] ${answered ? 'ANSWERED' : 'gap'} — ${answer.slice(0, 160).replace(/\n/g, ' ')}`);
}
const gaps = results.filter((r) => !r.answered).length;
writeFileSync('data/cold-read.json', JSON.stringify({ v: 'fallvision-cold-read/1', model: MODEL, note: 'a local 7B read only the page and answered as each buyer persona', prose_chars: prose.length, personas: results.length, gaps, results }, null, 1) + '\n');
console.log(`cold-read: ${results.length - gaps}/${results.length} buyer questions answered from the page alone (model ${MODEL})`);
process.exit(gaps ? 1 : 0);
