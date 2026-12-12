import { AutoTokenizer } from '@huggingface/transformers';
import ort from 'onnxruntime-node';
import { ROUTING } from './cases.mjs';
const dir = './models/knowledgator/gliclass-small-v1.0';
const tok = await AutoTokenizer.from_pretrained(dir, { local_files_only: true });
const s = await ort.InferenceSession.create(`${dir}/onnx/model-int8-quantized.onnx`, { intraOpNumThreads: 2 });
const T = (e) => ({ input_ids: new ort.Tensor('int64', BigInt64Array.from(e.input_ids.data), e.input_ids.dims), attention_mask: new ort.Tensor('int64', BigInt64Array.from(e.attention_mask.data), e.attention_mask.dims) });
const sets = {
  short: { researcher: 'research', coder: 'coding', reviewer: 'code review' },
  verbs: { researcher: 'find information', coder: 'write code', reviewer: 'review code' },
  topics: { researcher: 'question', coder: 'feature or bug fix', reviewer: 'audit' },
};
for (const [name, labels] of Object.entries(sets)) for (const order of ['text-first', 'labels-first']) {
  const ids = Object.keys(labels); const p = ids.map((i) => `<<LABEL>>${labels[i]}`).join('') + '<<SEP>>';
  let ok = 0;
  for (const [task, gold] of ROUTING) {
    const out = await s.run(T(await tok(order === 'text-first' ? task + p : p + task)));
    const l = Array.from(out.logits.data); if (ids[l.indexOf(Math.max(...l))] === gold) ok++;
  }
  console.log(name.padEnd(7), order.padEnd(13), `${ok}/15`);
}
