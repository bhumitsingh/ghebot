import { getLlama, LlamaChatSession, LlamaCompletion } from 'node-llama-cpp';
const llama = await getLlama({ gpu: false });
console.log('build', llama.buildType, 'cpu threads', llama.cpuMathCores, 'max', llama.maxThreads);
const model = await llama.loadModel({ modelPath: './models/unsloth/Qwen3-0.6B-GGUF/Qwen3-0.6B-Q4_K_M.gguf' });
for (const threads of [2, 4]) {
  const ctx = await model.createContext({ contextSize: 1024, threads });
  const comp = new LlamaCompletion({ contextSequence: ctx.getSequence() });
  const prompt = 'The quick brown fox jumps over the lazy dog. '.repeat(15);
  let n = 0; const t = performance.now(); let first = 0;
  await comp.generateCompletion(prompt, { maxTokens: 40, temperature: 0, onToken: (tk) => { if (!first) first = performance.now(); n += tk.length; } });
  const end = performance.now();
  console.log(`threads ${threads}: prompt ${model.tokenize(prompt).length} tok in ${Math.round(first - t)} ms; ${n} tok generated at ${(n / ((end - first) / 1000)).toFixed(1)} tok/s`);
  await ctx.dispose();
}
