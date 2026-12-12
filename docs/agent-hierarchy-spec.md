# Feature spec: agent hierarchy (lead agent and sub-agents)

Status: version 1 implemented (rollout steps 1–6); revision 2
Owner: Agent Desk
Scope: main process (`src/main/`), shared types (`src/shared/`), chat UI (`src/renderer/`)

Revision 2 changes:

- Fixed claims that did not match the code: `list_files` did not exist, and the policy had no read-only command check (sections 6.5, 6.9).
- Resolved the provider-error contradiction between 6.2 and 6.8.
- Added a size cap on sub-agent results, step accounting, and narrower shared grants (6.2, 6.3, 6.4).
- Added seams for Phase 2 (7.5) and decision helpers (section 8), with local benchmark results.
- Added Phase 2: the multi-level "company" hierarchy and per-bot isolation (section 9).

## 1. Problem

Agent Desk runs one agent per chat. Every task, from reading a file to running a build to researching a question, goes through the same loop with the same full tool list and the same growing message history. This causes three problems:

- **Context bloat.** Exploratory work (reading many files, fetching pages) fills the chat's history and makes later turns slower and more expensive.
- **Over-broad power.** Every step can use every tool, so a task that only needs reading can still write or run commands.
- **No way to split work.** The user cannot ask for a focused helper, and the agent cannot hand off a self-contained subtask.

## 2. Goals

- The lead agent can delegate a focused subtask to a **sub-agent** with its own role, tools, and fresh context.
- A sub-agent's result returns to the lead as a single text answer. Its intermediate steps stay out of the lead's history.
- Sub-agents never have more power than the lead. Every tool call still goes through the existing permission policy and approval flow.
- Delegation is visible in the chat. The user can see what a sub-agent was asked, which tools it used, and what it returned.

## 3. Non-goals (first version)

Phase 2 (section 9) plans for the first five of these. Version 1 must not make them harder: the shared loop, bot definitions and events below are designed to carry depth, per-bot models and per-bot runners later.

- Sub-agents spawning their own sub-agents. The tree is one level deep.
- Parallel sub-agents. Runs are sequential (see decision D1).
- User-defined bots. Only built-in presets ship.
- Sub-agents working across chats or sharing memory between runs.
- Sub-agents using a different model or provider than the lead. They use the chat's configured model.

## 4. Concepts

| Term | Meaning |
| --- | --- |
| **Lead agent** | The agent the user talks to in a chat. It runs the existing `runTurn` loop and holds the conversation history. |
| **Sub-agent** | A bot the lead delegates to. It runs a turn with its own system prompt, message history, tool allowlist, and step limit. |
| **Bot definition** | Static configuration for a sub-agent type: `id`, `name`, `role`, `systemPrompt`, `tools`, `maxSteps`. |
| **Delegation** | One call to the `delegate` tool, which starts one sub-agent run and returns its result. |
| **Run** | One sub-agent execution, from start to a final answer, error, or stop. |

## 5. User stories

1. As a user, I ask a question that needs reading many files. The lead hands the reading to a Researcher, and I get a short summary without the file contents filling the chat.
2. As a user, I ask for a change to be reviewed. The lead asks a Reviewer, which can read but cannot write, to check it.
3. As a user, when a sub-agent wants to write or run a command, I see the same approval prompt as today, and it names the sub-agent that asked.
4. As a user, I can open a delegation card to see the task, the tools the sub-agent used, and its final answer.
5. As a user, I can stop a chat, and any running sub-agent stops with it.

## 6. Behavior

### 6.1 Lead agent

- The lead's tool list is the existing tools plus `delegate`.
- The lead decides when to delegate. The `delegate` tool description tells it which bot to pick and when delegation helps.
- The lead's system prompt is unchanged apart from a short section describing the available bots.

### 6.2 The `delegate` tool

Arguments:

- `bot` (string, required): one of the built-in bot ids.
- `task` (string, required): a self-contained instruction. The sub-agent sees only this and the bot's own system prompt, so the lead must include every fact the sub-agent needs.

Result to the lead:

- On success: the sub-agent's final answer as text.
- On failure (step limit, provider error, stopped): an error result with a short reason and any partial answer, so the lead can decide what to do next. A denied approval is not a failure; see 6.8.
- **Size cap:** the result is cut to `MAX_DELEGATION_RESULT_CHARS` (proposed 8,000), the same way long tool output is cut, with a note that it was shortened. The full answer stays on the delegation card. Without the cap, one long answer would bring back the context bloat this feature exists to remove.

Rules:

- `delegate` itself does not require approval. Approval is required per tool call the sub-agent makes, as it is for the lead.
- A `delegate` call cannot start while another sub-agent run is active in the same chat (see D1).
- Nested `delegate` calls are refused with an error result. The sub-agent's tool list never includes `delegate`.

### 6.3 Sub-agent run

- **Context:** a new message history containing only the `task` as the user message. The lead's history is not sent.
- **System prompt:** the bot's `systemPrompt` followed by the workspace path and the same safety notes the lead gets.
- **Tools:** the bot's `tools` allowlist, intersected with what the lead has. A bot cannot be granted a tool the lead cannot use.
- **Step limit:** the bot's `maxSteps`, capped at the global `MAX_STEPS` (currently 12, in `src/main/agent.ts`). Reaching the limit ends the run with an error result.
- **Step accounting:** a sub-agent's steps are counted against its own limit, not the lead's. The `delegate` call itself uses one of the lead's steps. Because a few delegations can use up much of a lead turn, the lead's system prompt says to delegate whole subtasks rather than single lookups.
- **Model and provider:** the chat's configured provider and model.
- **Stopping:** the chat's stop control aborts the lead's signal, which also aborts the sub-agent run. The `delegate` tool returns a "stopped" result.

### 6.4 Permissions

- The policy function `decide()` runs for every sub-agent tool call with the same inputs as for the lead: tool name, arguments, the chat's permission mode, the denylist, and the chat's grants.
- Approval prompts show the sub-agent's name, e.g. "Researcher wants to run `git log`".
- "Allow for this chat" grants are shared across the lead and all sub-agents in the same chat, **except command grants** (see D6).
  - Today a command grant is keyed by program name (`run_command:npm`, from `decide()` in `src/main/tools/policy.ts`). Shared, an "allow `npm`" given while the Coder ran `npm test` would also let the lead or any bot run `npm publish` without asking.
  - Proposed: `write_file` grants stay shared. `run_command:*` grants are keyed by agent as well (`coder:run_command:npm`), so each bot earns its own command grants.
- A bot's allowlist only removes tools. It never bypasses approval, the denylist, or read-only mode.

### 6.5 Built-in bots (first version)

| Id | Name | Tools | Max steps | Purpose |
| --- | --- | --- | --- | --- |
| `researcher` | Researcher | `read_file`, `list_files`, `web_fetch` | 8 | Gather and summarize information without changing anything. |
| `coder` | Coder | `read_file`, `list_files`, `write_file`, `run_command` | 12 | Make a scoped change and verify it. |
| `reviewer` | Reviewer | `read_file`, `list_files`, `run_command` (read-only commands only, see 6.9) | 8 | Check changes for bugs and gaps and report findings. |

Notes:

- The tools that exist today are `read_file` and `write_file` (`src/main/tools/files.ts`), `run_command` (`shell.ts`) and `web_fetch` (`web.ts`).
- **`list_files` is new and is part of this work.** It lists a directory inside the workspace, with optional depth (max 3) and an entry cap. It is read-only, needs no approval, and uses the same workspace path checks as `read_file` (`src/main/tools/paths.ts`). The lead gets it too.
- **The Reviewer's command limit needs new policy code.** `decide()` today can only run, ask or refuse, and read-only mode refuses `run_command` outright. Section 6.9 adds a rule-based read-only command check. A bot marked `readOnlyCommands: true` may only run commands that check accepts; anything else is refused with a reason, not sent for approval.
- The Coder's writes still require approval in `ask` mode, and are auto-approved inside the workspace in `auto-edit` mode, as for the lead.

### 6.6 Chat UI

- A `delegate` call renders as a **delegation card** in the assistant message, in place of a plain tool card.
- Collapsed: bot name, a one-line task summary, and state (running, done, failed, stopped).
- Expanded: the full task, the sub-agent's tool calls (using the existing tool-card rendering), and its final answer.
- The bot's avatar (the existing bot faces) appears on the card. Each bot gets a fixed look per id.
- While a sub-agent runs, the chat shows the working state, as it does for the lead.

### 6.7 Persistence

- Sub-agent messages are stored on the conversation, nested under the `delegate` tool call that started them, so the card can be rebuilt after a restart.
- Stored sub-agent history uses the same `ChatMessage` shape as the lead's history.
- The lead's history sent to the model excludes sub-agent messages. Only the `delegate` tool result is included.

### 6.8 Limits and errors

| Case | Behavior |
| --- | --- |
| Sub-agent reaches `maxSteps` | Run ends; `delegate` returns an error result with the last text produced. |
| Unknown bot id | Error result listing the valid ids. No run starts. |
| Sub-agent tool denied by user | The tool returns "denied" to the sub-agent, as for the lead. The run continues. |
| Provider error during a run | Run ends; `delegate` returns the error text to the lead, and the lead's turn continues. The card shows "failed" with the friendly error title from `describeError` (`src/shared/errors.ts`). The chat's error card appears only if the lead's own model request fails. |
| Chat stopped | Run aborts; card shows "stopped". |
| Chat deleted mid-run | Run aborts; nothing is persisted to the deleted chat. |
| Result longer than `MAX_DELEGATION_RESULT_CHARS` | Lead gets the shortened text with a note; the card keeps the full answer. |
| Reviewer runs a command the read-only check rejects | Refused with the check's reason (e.g. "redirects output to a file"). No approval prompt. |

### 6.9 Read-only command check

A pure function, `isReadOnlyCommand(command): { ok: true } | { ok: false; reason }`, in `src/main/tools/policy.ts`, tested like the existing denylist. Rules only, no model (see 8.1 for why).

- **Allowed programs, with allowed subcommands where it matters:**
  - Read-only programs: `ls`, `cat`, `head`, `tail` (not `-f`), `wc`, `file`, `stat`, `du`, `pwd`, `echo`, `grep`, `rg` (not `--pre`), `find`, `tree` (not `-o`), `diff`, `which`, and `env` with no arguments.
  - `git`, only these subcommands: `status`, `log`, `diff`, `show` (none with `--output` or `--ext-diff`), `blame`, `branch` (listing flags only), `rev-parse`, `ls-files`, `grep`. `--no-pager` is the only option allowed before the subcommand.
  - `npm`, only these: `ls`/`list`, `outdated`, `view`/`info`, `audit` without `fix`.
  - Not yet: the project's test and typecheck scripts (e.g. `npm test`). These run code, so they need a per-bot "may ask for these" list on the bot definition; that arrives with bot definitions in rollout step 3. Until then a read-only bot cannot run them.
- **Rejected anywhere in the command:**
  - Output redirection (`>`, `>>`, `tee`).
  - Command substitution and backgrounding.
  - `find` with `-exec`, `-delete` or `-fprint`.
  - `sed -i`.
  - Any program not on the list.
- Pipes, `&&`, `||` and `;` are allowed only when every part passes. Splitting respects quotes, so `grep "a|b"` is one command.
- Also rejected: backslash escapes, unbalanced quotes, `VAR=value` prefixes, and programs given by path (`./ls`, `/bin/ls`). Discarding output (`2>/dev/null`, `>/dev/null`, `2>&1`) is allowed.
- An accepted command runs without approval; a rejected one is refused with the reason, even if the chat has a grant for that program.
- The check judges the command, not the repository. A hostile repository's own git config can still run programs during `git status`; per-bot sandboxes (9.3) cover that.
- The existing denylist still runs first. The check only narrows; it never approves a command the denylist or read-only mode refuses.

## 7. Architecture

### 7.1 File layout

```
src/main/agents/
  types.ts        BotDefinition, BotRun, DelegationResult
  presets.ts      built-in bot definitions
  delegate.ts     the delegate tool (AgentTool implementation)
  run-bot.ts      runs one sub-agent turn using the shared loop
src/main/tools/files.ts   add the list_files tool
src/main/tools/policy.ts  add isReadOnlyCommand; agent-scoped command grant keys
src/shared/types.ts       add BotId, DelegationMessage, ChatMessage.delegation
src/renderer/components/DelegationCard.tsx
```

### 7.2 Reusing the loop

`runTurn` currently assumes one conversation and emits events for it. The change:

- Extract the step loop into a function that takes a message list, tools, system prompt, step limit, and an `emit` callback, and returns the final assistant text.
- `runTurn` calls it with the lead's messages and the full tool list.
- `runBot` calls it with a fresh message list, the bot's tools, and an `emit` that wraps events with the parent `delegate` call id.

No behavior changes for the lead.

### 7.3 Events

New event types on `AgentEvent`:

- `delegation-start` `{ conversationId, callId, bot, task }`
- `delegation-event` `{ conversationId, callId, event }`, where `event` is a normal `text` or `message` event from the sub-agent
- `delegation-end` `{ conversationId, callId, status: 'done' | 'failed' | 'stopped', result }`

The renderer folds `delegation-event` into the matching card. Events for other chats are dropped, as they are today.

### 7.4 Concurrency

- Each chat already has a run registry keyed by conversation id. A sub-agent run uses a child `AbortController` linked to the lead's signal.
- Only one delegation is active per chat (D1), so the `delegate` tool checks the registry before starting.

### 7.5 Seams for Phase 2

Version 1 keeps these shapes general so Phase 2 needs no rewrite:

- `BotDefinition` has optional `model`, `reportsTo`, `runner` fields. Version 1 ignores them and always uses the chat's model, the lead as parent, and the shared exec worker.
- `runBot` takes the command runner as a dependency (today's `ExecHost`), not a global, so Phase 2 can pass a per-bot sandbox or VM runner.
- Delegation events carry a `path` (list of call ids from the lead down). In version 1 it always has length 1.

## 8. Decision helpers (classifiers)

Some decisions could be made by a small classifier model instead of the chat model: which bot gets a task, whether a worker's answer is good enough, and whether fetched text contains instructions aimed at the agent. This section records what was tested and what version 1 uses.

### 8.1 Rules

- **A model never approves a command.** Command approval stays with `decide()`, the denylist and the read-only check (6.9). A classifier may only add caution: turn "run" into "ask" or "refuse", never the reverse. Models can be talked round by text they read (a fetched page, a file), and fixed rules cannot.
- Every helper sits behind one interface, `Classifier`, with interchangeable back ends: `rules`, `local` (on-device models), `hosted` (e.g. Jev from TypeSafe AI, a hosted decision API). If a back end is slow, down or not configured, the caller falls back to the default behavior below without an error.
- Hosted back ends send text off the computer (tasks, commands, page contents), so they are off by default and each use needs its own switch in Settings.

### 8.2 Local benchmark (2026-12-09)

Tested on the target machine: Intel Celeron 5205U, 2 cores, **no AVX2**, 7 GB RAM, no GPU. Runtimes: onnxruntime-node via transformers.js for the encoders, node-llama-cpp for Qwen. Test sets were small and hand-written (15 routing tasks, 16 injection texts, 6 work checks), so the numbers are indicative only. Scripts, cases and setup steps are in `bench/classifiers/`.

| Model (licence) | Task | Result | Latency | Extra RAM |
| --- | --- | --- | --- | --- |
| ProtectAI `deberta-v3-base-prompt-injection-v2` (Apache 2.0), fp32 ONNX | Injection in fetched text | Caught 8/8; 2 false alarms on 8 benign texts, both imperative ("Ignore the warning about…", "paste your API key into…") | 220 ms per sentence, 3.9 s per 512-token chunk | ~1.1 GB |
| Knowledgator `gliclass-small-v1.0` (Apache 2.0), int8 ONNX | Routing to 3 bots | 6 to 12 of 15 depending on label wording; the best wording was tuned on the test set | 140 ms | ~0.5 GB |
| Qwen3 0.6B Q4_K_M (Apache 2.0), JSON-schema output | Routing | 6/15, nearly everything sent to Researcher | ~14 s | ~0.85 GB |
| | Work check | 4/6; passed two empty answers as complete | ~23 s | |
| | Injection | 5/8, no false alarms | ~10 s | |

Without AVX2, llama.cpp processes prompts at about 9 tokens per second on this CPU, so any generative model is too slow for in-loop decisions here. A CPU with AVX2 or a GPU would change this.

### 8.3 What version 1 uses

| Decision | Version 1 | Optional later |
| --- | --- | --- |
| Command approval | Rules only (`decide()`, denylist, 6.9) | Never a model |
| Which bot gets a task | The lead model, through the `delegate` tool description | Embedding router (semantic-router style, with a small embedding model such as all-MiniLM-L6, Apache 2.0) and 5–10 example tasks per bot; needs its own test before use |
| Is a worker's answer complete | Not checked in v1; the lead reads the result | Chat-model check by the parent in Phase 2 (9.2) |
| Injection in `web_fetch` results | Off in v1 | ProtectAI v2 as a **warning only**: a badge on the tool card and a note to the agent, never a block. Check only the first two 512-token chunks, in the background, so fetches are not delayed. Needs an int8 build (~180 MB) to cut the 1.1 GB memory cost |

## 9. Phase 2: company hierarchy and per-bot isolation

Phase 2 starts only after version 1 ships and its acceptance criteria pass. It is listed here so version 1's design does not block it.

### 9.1 Org chart

- Bots form a tree: the lead (the "CEO") at the root, leads under it, workers under them. The default template is CEO → Engineering lead (Coder, Tester) and Research lead (Researcher).
- An **Org chart** view in the sidebar shows the tree. The user can add, remove, rename and move bots, and set each bot's role, prompt, model, tools, step limit and isolation. Avatars reuse the existing bot faces and animate while a bot works.
- A bot may delegate only to its direct reports (`delegate` lists only those). Depth is capped at 3 levels below the user.
- Bots may use different models (D5 revisited), e.g. a cheaper model for workers. A bot's model must support tool calls; Settings checks this with a test request when the model is chosen.

### 9.2 Running in parallel and reporting up

- Siblings may run in parallel (D1 revisited) once approvals can be batched: one prompt lists every pending action with the bot that asked, and each can be allowed or denied.
- A parent checks each child's result before using it, with one chat-model call against the task ("does this answer the task? what is missing?"). An incomplete result is sent back once with the gaps listed.
- `ask_manager(question)` lets a worker ask its parent a question; the parent answers from its own context or passes it up. Only the root may ask the user.

### 9.3 Per-bot isolation

Each bot runs its commands in its own runner instead of the shared exec worker.

| Runner | Isolation | Cost per bot on the target machine | Use |
| --- | --- | --- | --- |
| `sandbox` (default) | bubblewrap: own mount view (workspace read-write or read-only per bot, rest of home hidden), own process and IPC namespace, optional no network, own temp and home folders | About 0 MB, starts in about 10 ms | Every bot by default |
| `vm` (opt-in per bot) | QEMU/KVM microVM: own kernel and disk, a shared read-only base image plus a per-bot copy-on-write overlay, workspace shared through virtiofs or 9p, commands sent over vsock | 256–512 MB RAM, 1–3 s to start | Bots that install packages or run untrusted code |

- On the target machine (2 cores, 7 GB RAM) about 3–4 VMs fit at once, so VMs start on demand, pause when their bot is idle, and stop after a timeout. Agent Desk shows how many are running.
- Prerequisites checked at runtime, with a clear message if missing: `/dev/kvm` access (present for the current user), `qemu-system-x86_64` (installed), `bwrap` (installed), and a base image (built or downloaded once, with the user's approval).
- The permission policy still runs in the main process before anything reaches a runner. Isolation limits the damage of an approved command; it does not replace approval.

## 10. Open decisions

These are the defaults proposed in the discussion. Each needs sign-off before implementation.

| # | Decision | Proposed default | Why |
| --- | --- | --- | --- |
| D1 | Parallel or sequential sub-agents | Sequential, one active delegation per chat | Parallel runs stack approval prompts and make the chat hard to follow. Revisit once approvals can be batched. |
| D2 | Built-in roster | Researcher, Coder, Reviewer (section 6.5) | Covers reading, changing, and checking. Each maps to a clear permission level. |
| D3 | Nested delegation | Not allowed | Keeps the tree one level deep and the approval flow simple. |
| D4 | User-defined bots | Not in v1 | Needs a settings UI and validation. Add after built-ins prove useful. |
| D5 | Sub-agent model | Same as chat | Avoids a second provider config. Revisit if a cheaper model for Researcher is wanted. |
| D6 | Sharing "Allow for this chat" grants | File-write grants shared; command grants per agent (6.4) | A program-level command grant is too broad to hand to every bot. |
| D7 | Classifier models in v1 | None; rules for commands, the lead model for routing (8.3) | Local generative models are too slow on the target CPU; the fast local classifiers were not accurate enough for routing. |
| D8 | Phase 2 default isolation | bubblewrap sandbox per bot, VM opt-in (9.3) | Full VMs fit only 3–4 at once on the target machine. |

## 11. Acceptance criteria

1. A lead turn can call `delegate` with each of the three bots, and the sub-agent runs with only its allowlisted tools (verified by tests on the tool list passed to the provider).
2. The lead's message history sent to the model contains no sub-agent messages.
3. A sub-agent write in `ask` mode shows an approval prompt that names the bot. Denying it returns "denied" to the sub-agent and the run continues.
4. A `delegate` call from a sub-agent is refused and the sub-agent's tool list does not include `delegate`.
5. A sub-agent reaching `maxSteps` ends with an error result, and the lead turn continues normally.
6. Stopping the chat during a sub-agent run stops the sub-agent. The card shows "stopped".
7. Reloading the app shows the delegation card with its task, tool calls, and answer.
8. Existing tests in `test/agent.test.ts` and `test/policy.test.ts` pass unchanged, apart from settings fixtures if the shape changes.
9. New tests cover: tool allowlist intersection, nested-delegation refusal, step-limit result, one-delegation-at-a-time, and history isolation.
10. `list_files` lists only inside the workspace, respects the depth and entry caps, and needs no approval.
11. `isReadOnlyCommand` accepts the allowed commands and rejects redirection, substitution, `find -exec`, `sed -i`, `git push`, `npm install` and unknown programs. The Reviewer cannot run a rejected command in any permission mode.
12. A delegation result longer than the cap reaches the lead shortened, and the card shows the full text.
13. A command grant given while one bot ran does not let another bot run that program without asking.

## 12. Testing plan

- **Unit (vitest):** `runBot` with a fake provider that scripts tool calls; policy checks for sub-agent calls; allowlist intersection; history isolation; `list_files`; a table of commands for `isReadOnlyCommand`; result cap; agent-scoped grants.
- **Integration:** a chat turn that delegates to Researcher, with `web_fetch` stubbed.
- **Manual:** run the dev app, delegate a read-only task, confirm the card, the approval prompt wording, and the stop behavior.

## 13. Risks

- **Lead over-delegates** and makes simple questions slower. Mitigation: the `delegate` description says when not to use it, and the first version logs delegation counts so we can tune the wording.
- **Sub-agent loses context** because the task text is too thin. Mitigation: the lead's system prompt asks for self-contained tasks, and the card shows the task so the user can see what was sent.
- **Approval fatigue** from more prompts. Mitigation: file-write grants are shared across agents, and the Reviewer's read-only commands need no approval. Command grants are per agent (D6), which costs some extra prompts in exchange for not handing one bot's grant to all of them.
- **Read-only check too strict or too loose.** Too strict makes the Reviewer useless; too loose lets it change things. Mitigation: start with a short allowlist, test it with a table of commands, and widen it only from real refusals in use.
- **Refactoring `runTurn`** risks breaking the lead. Mitigation: extract the loop with no behavior change first, covered by the existing agent tests before any sub-agent code lands.
- **Model without tool calling.** Delegation depends on the model calling tools. The default NIM model (`nvidia/nemotron-3-ultra-550b-a55b`) has not yet been tested with a real key. Mitigation: test tool calling with the default model before step 3 of the rollout.

## 14. Rollout

Steps 1–6 are done (2026-12-09). Step 6 ran in the real app against a scripted local model server, not a real provider. A run with a real key and the default NIM model is still needed to confirm the model calls tools reliably. Delegation shipped **on by default**, with a "Let the agent use helper bots" switch in Settings.

1. Extract the shared loop from `runTurn`, with no behavior change. Existing tests must pass.
2. Add `list_files`, `isReadOnlyCommand` and agent-scoped command grants, with tests. These are useful to the lead on their own and can ship before delegation.
3. Add bot types, presets, and `runBot` with tests.
4. Add the `delegate` tool (with the result cap) and wire it into the lead's tool list.
5. Add delegation events and the renderer card.
6. Manual test pass with a real key, then decide whether to enable by default or behind a settings toggle.
7. Phase 2 (section 9), as a separate spec revision, once version 1's acceptance criteria pass.
