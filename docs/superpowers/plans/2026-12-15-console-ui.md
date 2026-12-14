# Console UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move every ghebot screen to the console look, with a top tab strip and inline approvals.

**Architecture:** One token set (dark + light) at the top of `src/renderer/styles.css`; the street layer is deleted; structural rules stay and read the tokens; console-specific rules sit in their screen's section. Two new components (TabStrip, ApprovalRow) and one pure helper (`routeApprovals`) carry the behaviour changes.

**Tech Stack:** Electron, React, TypeScript, plain CSS, vitest, Playwright over CDP for the live check.

**Spec:** `docs/superpowers/specs/2026-12-15-console-ui-design.md`. Visual reference: the "ghebot Console UI" design (Chat, Library, Light, Dialogs) and "ghebot Security-Console UI" (Hub, Settings, First experience).

## Global Constraints

- Colours exactly as the spec's token table; fonts Space Grotesk (300/400/500/700) and JetBrains Mono (400/500), bundled; Anton removed.
- Text contrast ≥ 4.5:1; targets ≥ 44px for primary actions; focus rings kept.
- No remote fonts or assets.
- Behaviour unchanged except the tab strip and inline approvals.

## Review Focus

- Two approvals arrive for the open bot: the row shows the first, the second follows after answering. (test in Task 3)
- An approval arrives while the hub or library is showing: it must use the dialog, never vanish. (test in Task 3)
- An approval with no bot id: dialog. (test in Task 3)
- Switching bots while an approval is inline: it moves to the dialog. (test in Task 3)
- Window controls must remain reachable on every view, including with a side panel open. (live check in Task 5)

---

### Task 1: Tokens, fonts, and removing the street layer

**Files:** Modify `src/renderer/styles.css`, `src/renderer/main.tsx`, `package.json`

- [ ] Replace the dark `:root` and light `:root[data-theme='light']` blocks with the spec tokens. Names: `--bg-main` (ground), `--bg-sidebar` (deep panel), `--surface`, `--surface-hover`, `--surface-inner`, `--surface-inner-hover`, `--border`, `--divider`, `--border-strong`, `--border-focus`, `--text`, `--text-secondary`, `--text-label`, `--text-placeholder`, `--text-faint`, `--accent`, `--on-accent`, `--accent-text`, `--accent-pressed`, `--alert`, `--on-alert`, `--alert-text`, `--danger`, `--ok`, `--grid-line`, `--font-ui`, `--font-mono`.
- [ ] Delete the "Street style" block. Point the artifact and library rules at the new tokens; drop hard offset shadows and 2px outlines there.
- [ ] Fonts: import Space Grotesk 300 and JetBrains Mono 400; remove `@fontsource/anton` from imports and dependencies.
- [ ] `npx tsc --noEmit -p .` and `npx vitest run` pass. Commit.

### Task 2: Tab strip and layout

**Files:** Create `src/renderer/components/TabStrip.tsx`; modify `App.tsx`, `Sidebar.tsx`, `TopBar.tsx`, `BotHub.tsx`, `Library.tsx`, `CustomizePanel.tsx`, `Artifacts.tsx`, `styles.css`

**Interfaces:** Produces `type MainView = 'chat' | 'hive' | 'library'` and `TabStrip({ view, onView(view: MainView), onOpenSettings(), running: number, total: number, showWindowControls })`.

- [ ] App keeps `view: MainView` instead of `hubOpen` and `libraryOpen`. `.app` becomes a column: TabStrip, then `.app-body` grid (sidebar, main, side panel).
- [ ] The strip is the only place with WindowControls and the drag area. Remove the controls from TopBar, hub and library title bars, and the side panels.
- [ ] Sidebar loses its hub and library buttons; it keeps search and New bot.
- [ ] Commit.

### Task 3: Inline approvals

**Files:** Create `src/renderer/approvals.ts`, `src/renderer/components/ApprovalRow.tsx`; modify `App.tsx`, `ChatView.tsx`, `ApprovalDialog.tsx`; Test `test/approvals-route.test.ts`

**Interfaces:** `routeApprovals(queue: ApprovalRequest[], activeId: string | null, view: MainView): { inline?: ApprovalRequest; dialog?: ApprovalRequest }`. `inline` = first request whose `conversationId === activeId` while `view === 'chat'`; `dialog` = first request that is not that one's chat-eligible kind (different bot, no bot id, or any request when view isn't chat).

- [ ] Write tests: one for the open bot → inline only; one for another bot → dialog; inline and dialog together; view `hive` → dialog; missing `conversationId` → dialog; two for the open bot → inline is the first.
- [ ] Run, see them fail; implement; run, see them pass.
- [ ] App answers approvals by id (`answerApproval(id, decision)`). ChatView renders `ApprovalRow` last when given one. ApprovalDialog shows "go to bot →" when the request's bot isn't the open one.
- [ ] Commit.

### Task 4: Screens

**Files:** `Sidebar.tsx`, `TopBar.tsx`, `Composer.tsx`, `ToolCard.tsx`, `AuthScreen.tsx`, `BotHub.tsx`, `Library.tsx`, `styles.css`

- [ ] Sidebar: "ghebot" wordmark, `// crew` labels, bot rows show a status tag: `running` (accent), `NEEDS_YOU (n)` (alert chip), else `idle`.
- [ ] Chat header: mono kicker (`bot · job` or `bot`), headline `Title.` or `Title. On it.` (thin, accent), mode chip `mode · model` in mono.
- [ ] Tool cards as log blocks; user bubble light on dark; assistant bubble outlined; composer with a `>` prompt and an icon send button.
- [ ] Hub, library, settings, sign-in, dialogs and artifact panel restyled to the console look; sign-in copy from the console canvas.
- [ ] Typecheck, tests. Commit.

### Task 5: Live check

- [ ] In the test profile: screenshots of chat, hub, library, settings, sign-in, new bot, approval inline and dialog, in dark and light; window controls reachable everywhere; no console errors. Fix what's off. Commit.
