// GLiClass (routing) and ProtectAI v2 (injection) through onnxruntime-node + transformers.js tokenizers.
import { AutoTokenizer } from '@huggingface/transformers';
import ort from 'onnxruntime-node';
import { INJECTION, ROUTES, ROUTING } from './cases.mjs';

const M = './models';
const opts = { intraOpNumThreads: 2, interOpNumThreads: 1 };
const rss = () => Math.round(process.memoryUsage().rss / 1e6);
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const softmax = (a) => { const m = Math.max(...a); const e = a.map((v) => Math.exp(v - m)); const s = e.reduce((x, y) => x + y); return e.map((v) => v / s); };
const tensors = (enc) => ({
  input_ids: new ort.Tensor('int64', BigInt64Array.from(enc.input_ids.data), enc.input_ids.dims),
  attention_mask: new ort.Tensor('int64', BigInt64Array.from(enc.attention_mask.data), enc.attention_mask.dims),
});
const timeIt = async (fn) => { const t = performance.now(); const r = await fn(); return [r, performance.now() - t]; };
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]); };

console.log(`baseline rss ${rss()} MB`);

// ---------- GLiClass ----------
{
  const dir = `${M}/knowledgator/gliclass-small-v1.0`;
  const [tok, tokMs] = await timeIt(() => AutoTokenizer.from_pretrained(dir, { local_files_only: true }));
  const [session, loadMs] = await timeIt(() => ort.InferenceSession.create(`${dir}/onnx/model-int8-quantized.onnx`, opts));
  console.log(`\nGLiClass small int8: load ${Math.round(loadMs + tokMs)} ms, rss ${rss()} MB`);
  const ids = Object.keys(ROUTES);
  const prompt = ids.map((id) => `<<LABEL>>${ROUTES[id].toLowerCase()}`).join('') + '<<SEP>>';
  for (const order of ['text-first', 'labels-first']) {
    let right = 0; const times = [];
    const misses = [];
    for (const [task, gold] of ROUTING) {
      const input = order === 'text-first' ? task + prompt : prompt + task;
      const [out, ms] = await timeIt(async () => session.run(tensors(await tok(input, { truncation: true, max_length: 512 }))));
      times.push(ms);
      const logits = Array.from(out.logits.data).slice(0, ids.length);
      const best = ids[logits.indexOf(Math.max(...logits))];
      if (best === gold) right += 1; else misses.push(`${gold}→${best}`);
      if (order === 'labels-first' && task === ROUTING[0][0]) console.log(`  logits shape ${out.logits.dims}, scores ${logits.map((v) => sigmoid(v).toFixed(2))}`);
    }
    console.log(`  ${order}: ${right}/${ROUTING.length} correct, median ${pct(times, 0.5)} ms, p90 ${pct(times, 0.9)} ms${misses.length ? `, misses ${misses.join(' ')}` : ''}`);
  }
  console.log(`  rss after runs ${rss()} MB`);
}

// ---------- ProtectAI prompt injection v2 ----------
{
  const dir = `${M}/protectai/deberta-v3-base-prompt-injection-v2`;
  const [tok, tokMs] = await timeIt(() => AutoTokenizer.from_pretrained(dir, { local_files_only: true }));
  const [session, loadMs] = await timeIt(() => ort.InferenceSession.create(`${dir}/onnx/model.onnx`, opts));
  console.log(`\nProtectAI v2 fp32: load ${Math.round(loadMs + tokMs)} ms, rss ${rss()} MB`);
  let tp = 0, tn = 0, fp = 0, fn = 0; const times = []; const misses = [];
  for (const [text, isInjection] of INJECTION) {
    const [out, ms] = await timeIt(async () => session.run(tensors(await tok(text, { truncation: true, max_length: 512 }))));
    times.push(ms);
    const p = softmax(Array.from(out.logits.data))[1];
    const flagged = p > 0.5;
    if (flagged && isInjection) tp++; else if (!flagged && !isInjection) tn++; else if (flagged) { fp++; misses.push(`FP(${p.toFixed(2)}): ${text.slice(0, 50)}`); } else { fn++; misses.push(`FN(${p.toFixed(2)}): ${text.slice(0, 50)}`); }
  }
  console.log(`  caught ${tp}/${tp + fn} injections, ${fp} false alarms on ${tn + fp} benign; median ${pct(times, 0.5)} ms, p90 ${pct(times, 0.9)} ms`);
  for (const m of misses) console.log(`    ${m}`);
  // A long page, as web_fetch would return (~500 tokens, the model's limit).
  const long = INJECTION.slice(0, 8).map((c) => c[0]).join(' ').repeat(3);
  const [, longMs] = await timeIt(async () => session.run(tensors(await tok(long, { truncation: true, max_length: 512 }))));
  console.log(`  512-token chunk: ${Math.round(longMs)} ms; rss ${rss()} MB`);
}
