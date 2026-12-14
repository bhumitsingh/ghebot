# Console UI redesign

**Date:** 2026-12-15
**Status:** Approved ("yes proceed with console ui")
**Source look:** the "ghebot Security-Console UI" canvas in the owner's Claude library (Chat, Hub, Settings, First experience, Landing artboards)

## Intent

Replace the street look on every screen with one console look, so ghebot feels like one product. The console canvas is the reference for colour, type, spacing and tone. Screens it doesn't cover (artifact panel, library, connections, dialogs, light theme) are designed here in the same language.

## Goals

- One stylesheet built on one set of design tokens. The base, additions and street layers in `src/renderer/styles.css` are replaced, not overridden again.
- Every screen moves over: sidebar, top bar, chat, composer, tool cards, delegation and identity cards, artifact cards and panel, hub, library, settings (all panes), sign-in, new-bot dialog, approval, key setup, customise panel, account menu, info dialogs.
- Dark is the console look. Light is a "paper console" version with the same layout. Appearance → System keeps working.
- All features and behaviour stay as they are, apart from the two navigation and approval changes below.

## Non-goals

- New features beyond the navigation strip and the inline approval row.
- The landing page artboard (that's a website, not the app).
- Windows-specific styling.

## Anti-goals

- A reskin that leaves old street rules underneath ("third layer").
- Losing keyboard access, focus rings or 44px targets, or dropping contrast below 4.5:1 for text.
- Remote fonts. Everything stays bundled.

## The look

| Token | Dark | Light (paper console) |
| --- | --- | --- |
| Ground | `#07110C` with a 32px grid of `#0F2018` lines | `#F2F5EF` with a grid of `#E1E8DD` |
| Deep panel (strip, sidebar, logs) | `#050C08` | `#E8EEE4` |
| Raised surface | `#0A1A12` / selected `#0E2419` | `#FFFFFF` / selected `#E3F2E7` |
| Line | `#1C3A2A`, strong `#2B5A40` | `#C9D6C8`, strong `#8FAA95` |
| Text | `#CFF5D8`, muted `#8FB8A0`, faint `#4E7A62` | `#0B1F14`, muted `#476553`, faint `#7E9786` |
| Accent (fills, primary buttons) | `#5CFF8A` on `#04140A` | `#0E7A3A` on `#FFFFFF` |
| Accent text | `#5CFF8A` | `#0E7A3A` |
| Alert (needs you, errors, deny) | `#FF4D5E` on `#1A0205` | `#C4142A` on `#FFFFFF` |

- Type: Space Grotesk for UI and headlines (headlines weight 300, tight tracking, large), JetBrains Mono for labels, status, tool output and the tab strip. Anton is removed.
- Labels read `// label`. Status tags are mono caps on a small square-cornered chip (`RUNNING`, `NEEDS_YOU`, `APPROVAL_NEEDED`).
- Corners: 6–8px controls, 10–14px panels. 1px lines, no hard offset shadows.

## Layout changes

1. **Top tab strip** (36px, mono): `chat.page`, `hive.section`, `library.section`, `settings.section`, then a right-aligned status (`console · N bots online`, N = bots with a running turn plus idle). It replaces the sidebar's hub and library buttons. Settings still opens as a window over the current view. The strip carries the window controls on Linux/Windows and is the drag area.
2. **Sidebar** becomes the "// crew" list: wordmark and New bot at the top, then sections and bots, each with a status tag (running / NEEDS_YOU (count) / idle). Search, pin, rename, sections and the account menu stay.
3. **Inline approval**: an approval for the open chat shows as an `APPROVAL_NEEDED` row at the end of the chat (summary, detail on expand, Allow once / Allow for this chat / Deny). Approvals for another bot keep the dialog, with a "go to bot" link. Same decisions and IPC as today.

## Approaches considered

- **A. Rewrite the stylesheet on new tokens and touch components where markup must change (chosen).** Clean result and one source of truth. Most work.
- **B. Add a console layer over the street layer.** Fastest, but it's the third-layer mess the anti-goals rule out.
- **C. Move to a CSS framework (Tailwind etc.).** Rewrites every component's markup for no visible gain, and adds a build dependency.

## Left to the builder

- How the stylesheet is split (one file or a few imported files) and token names.
- Exact light-theme shades, as long as they keep the contrast rule.
- Small spacing and size calls on screens the canvas doesn't show.
- Updating the e2e scripts and screenshots, and adding a test for the inline approval routing.
