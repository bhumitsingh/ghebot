# ADR-0001: How ghebot runs the Laya decision model

**Status:** Proposed
**Date:** 2026-12-14
**Deciders:** Bhumit (product owner)

## Context

Laya is an open decision model (Apache 2.0) that answers named questions about a text: pick one option, score a level, or give the probability of yes. See `docs/agent-hierarchy-spec.md` section 8 for where classifier-style decisions fit. Constraints:

- **Weights are PyTorch safetensors only.** The Hugging Face repo `convaiinnovations/laya` has no ONNX file.
- **The decision logic is Python.** `rl_common.py` builds the input (instructions, options as `[MASK]` markers, state) and runs a 2-layer head, a scorer and a confidence head on top of a ModernBERT-large encoder.
- **The app is Electron and Node.** The team wants Rust for this layer.
- **Target machine:** Intel Celeron 5205U, 2 cores, no AVX2, 7 GB RAM, no GPU.
- **Rule from section 8.1:** a model may only add caution (run → ask or refuse). It never approves a command.
- **Zero-shot quality is weak.** Laya's own typed-decision benchmark is near chance without fine-tuning, so every use needs calibration on our own examples.

## Decision

1. **Export Laya to ONNX once, on a development machine, with Python.** The export covers the encoder and the decision heads from the Python module. Python is needed only for this step.
2. **Run the ONNX model from a Rust helper program** using the `ort` crate (ONNX Runtime bindings). The helper rebuilds the input (the same text layout as `build_sequence`) and turns the outputs into choice, score or yes-probability.
3. **The helper is a separate process.** Electron starts it and talks to it over stdin and stdout with one JSON message per line. A crash or hang cannot take the app down. The helper runs only when a Settings switch is on (off by default).
4. **Start with the injection warning** (section 8.3): a `noul` question on fetched text, shown as a warning badge and a note to the agent, never a block.

## Options Considered

### Option A: ONNX export, Rust runtime via `ort` (chosen)

| Dimension | Assessment |
|-----------|------------|
| Complexity | Medium: one export script and a small Rust crate |
| Cost | Runtime is free; one-time export on a dev machine |
| Scalability | One helper process per app; fine for a personal tool |
| Team familiarity | Rust is new to this repo; ONNX export is standard PyTorch |

**Pros:** The model graph comes straight from the Python module, so parity risk is small. The Rust code covers only input building and output handling. Runtime has no Python dependency.

**Cons:** The export must be checked tensor by tensor against Python. The exported graph has to handle variable-length markers. A second toolchain (Python for export, Rust for runtime) must be kept working.

### Option B: Full Rust port with `candle`

| Dimension | Assessment |
|-----------|------------|
| Complexity | High: reimplement the encoder, the head layers and the heads |
| Cost | Several days of porting and parity testing |
| Scalability | Same as A |
| Team familiarity | Lowest of the options |

**Pros:** No Python anywhere, not even for the export. Reads safetensors directly.

**Cons:** Every layer is new code. Porting errors are likely and hard to spot. The effort is large for a first use.

### Option C: Python sidecar running Laya's own code

| Dimension | Assessment |
|-----------|------------|
| Complexity | Low: call the existing code |
| Cost | Python 3.10+, PyTorch and about 800 MB of weights on every user's machine |
| Scalability | Same as A |
| Team familiarity | Python is known here |

**Pros:** Least work, and the output matches the authors' code exactly.

**Cons:** It is not Rust, and it adds a heavy runtime dependency.

### Option D: Embed Python in Rust (PyO3)

**Pros:** One binary, with Laya's own code inside it.
**Cons:** Still needs Python and PyTorch at runtime, and it is harder to package than C. Rejected.

## Trade-off Analysis

- **A over B:** A reuses the trained graph as it is. B rewrites it by hand, which is where the errors would come from. The Rust work left in A is small enough to test thoroughly.
- **Separate process over napi-rs addon:** a Node addon runs inside Electron's main process, so a bug or a slow inference blocks the app. A process can be killed, restarted and timed out without affecting the window.
- **Injection warning first:** it needs one question and no routing labels. Routing needs labelled tasks for each helper bot, which we don't have. Injection still needs calibration, and the benchmark already showed false alarms on imperative benign text, so the warning must be checked on a benign set before it ships.

## Consequences

- **Easier:** A later decision can reuse the same helper with a new question set, no new runtime work.
- **Harder:** the export has to be repeated when the Laya version changes. Two toolchains must stay in working order.
- **To revisit:**
  - If ONNX export fails for the head layers, switch to Option B for those parts only.
  - If latency on the target CPU is above about 500 ms per check, run checks in the background and show results when they arrive.
  - Laya's own docs warn that `noul` can be pulled by its label pair, and that probabilities are over-confident. Fit a temperature per question on our data before using any score.
  - The no-AVX2 CPU has not been tested with ONNX Runtime. Measure it first.

## Action Items

1. [ ] Export spike: export encoder and heads to ONNX (opset 17+) from the Python module, and compare outputs with Python on 20 inputs. Stop if the maximum difference is above 1e-3.
2. [ ] Measure latency and memory of the exported model on the Celeron 5205U.
3. [ ] Rust helper crate `tools/laya-helper` using `ort`: input building, JSON-line protocol, timeouts.
4. [ ] Calibration set: the 16 injection texts from `bench/classifiers/cases.mjs`, plus at least 30 benign texts that use imperative words. Report false alarms.
5. [ ] Electron side: start and stop the helper, a Settings switch (off by default), and a warning badge on `web_fetch` cards.
6. [ ] Update section 8.3 of the spec with the measured numbers.
