# UI polish loop: state

## Goal (verifiable stop condition)
Every UI element in ghebot sits on the spacing grid (even pixel values, 2px steps), has no
clipped or overlapping visible text or controls at 1299x736 and 1100x736, and passes
`npm run typecheck` and `npx vitest run`.

## Verifier (maker != checker)
- Playwright over CDP (port 9335) on the running dev app. Reports off-grid spacing,
  text overflow, outside-viewport elements and overlapping buttons. Overlap compares only
  the visible part of each element, inside its scroll container.
- Typecheck and tests after each change.
- Screenshots reviewed by eye for what the script can't see.

## Decisions
- Grid: 2px steps. A strict 4px grid would flag normal 10px and 6px values.
- Target widths: 1299 and 1100. ghebot is a desktop app, so 390px phone width is out of scope.
- Auto centring margins are ignored by the check (computed to px, not design values).

## Budget
8 iterations. Used: 8. Stopped at budget.

## Iterations
1. Sidebar: hover pin/delete buttons covered the message preview. The text now reserves 68px while hovered or pinned.
2. Spacing batch: sidebar top 13px -> 12px; composer side padding 31px -> 32px; composer and textarea vertical padding 5px -> 6px; bot avatar inset rounded to an even value.
3. Composer textarea: border-box, so its auto-height doesn't overflow and show a scrollbar.
4. Chat area: 16px top fade so scrolled text fades out under the title bar instead of cutting off.
5. Settings: rows hang 14px into their margin, so their text and switches line up with the dropdowns above.
6. Account menu: hidden while the Changelog or Support dialog is open (it stayed behind the dialog).
7. Usage: stat grid hangs 14px so labels line up with headings. "not reported" placeholders are smaller.
8. Final check: zero issues at 1299 and 1100. Typecheck clean. 254 tests pass.

## Checked by eye
Hub (honeycomb), chat with messages, empty chat, account menu, Changelog dialog, Settings
panes General, Auto-review, Usage, Connections, Model & workspace.

## Not checked
- Vault pane, Support dialog, the customise panel (bot and profile), the new-bot dialog, the
  section context menu, and the light theme.
- The honeycomb's uneven spacing comes from where bots were placed; the geometry is consistent.

## Needs a human (escape hatch)
- Whether the phone-width layout should be supported at all (currently out of scope).
- Whether the honeycomb should snap to an even layout, or keep free placement.
