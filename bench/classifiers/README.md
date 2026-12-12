# Local classifier benchmark

Measures whether small local models are fast and accurate enough to make decisions for Agent Desk's bots. The results and conclusions are in [the agent hierarchy spec, section 8.2](../../docs/agent-hierarchy-spec.md).

This is a standalone script folder. The app does not import it, and its dependencies are not part of the app's.

## What it tests

| Script | Models | Decisions |
| --- | --- | --- |
| `bench-encoders.mjs` | GLiClass small (routing), ProtectAI prompt-injection v2 | Which bot gets a task; injection in fetched text |
| `gli-labels.mjs` | GLiClass small | How much the routing result depends on label wording |
| `bench-qwen.mjs` | Qwen3 0.6B, JSON-schema output | Routing, checking a worker's answer, injection |
| `qdiag.mjs` | Qwen3 0.6B | Raw prompt and generation speed, at 2 and 4 threads |

The test cases are in `cases.mjs`: 15 routing tasks, 16 injection texts (8 harmless, 8 attacks), and 6 work checks. They are small and hand-written, so treat results as rough.

## Running it

Needs Node 20 or newer. The models take about 1.25 GB, so keep them on a real disk, not in a RAM-backed `/tmp`.

```bash
npm install
```

`onnxruntime-node` is pinned to the version `@huggingface/transformers` bundles. A different version fails to load with a `VERS_x.y.z not found` error.

Download the models into `./models` (all are Apache 2.0):

```bash
dl() { mkdir -p "models/$1/$(dirname "$2")"; curl -fL -o "models/$1/$2" "https://huggingface.co/$1/resolve/main/$2"; }
for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json onnx/model.onnx; do dl protectai/deberta-v3-base-prompt-injection-v2 "$f"; done
for f in config.json tokenizer.json tokenizer_config.json special_tokens_map.json onnx/model-int8-quantized.onnx; do dl knowledgator/gliclass-small-v1.0 "$f"; done
dl unsloth/Qwen3-0.6B-GGUF Qwen3-0.6B-Q4_K_M.gguf
```

Then run any script:

```bash
node bench-encoders.mjs
```

```bash
node bench-qwen.mjs
```

`models/` and `node_modules/` are not kept in the project. Delete them when you are done.

## Notes

- GLiClass has no JavaScript wrapper. The scripts build its input by hand: `<<LABEL>>label…<<SEP>>` plus the text, in either order, then take the highest logit.
- Qwen3 decisions add `/no_think` to the prompt and a zero thought budget, so it answers without reasoning first.
- On a CPU without AVX2 (the first test machine was a Celeron 5205U), llama.cpp reads prompts at about 9 tokens per second, so each Qwen decision takes 10–20 seconds.
