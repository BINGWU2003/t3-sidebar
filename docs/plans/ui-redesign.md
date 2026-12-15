# T3 Sidebar UI & Interaction Redesign Plan

Agreed via 3-round design interview (15/15 decisions settled).

## Core Principles

1. **Scope**: Full Webview rewrite (visual system, interaction architecture, UI primitives, and progressive removal of the legacy 6,298-line `tokens.css`). Keep `src/host/` and `t3-sdk` protocol stable, adding only minimal host RPC adjustments when needed.
2. **Feature Retention with Progressive Disclosure**: Retain all existing capabilities (Sessions tree/subagents/side chats, Worktrees, Scheduled Tasks, Account & Usage, Remote Machines, PR/Guest, Session Find, Message Rail, Revert/Restore, Math/Mermaid/HTML), organizing secondary/low-frequency controls into popovers, menus, and sub-views so primary screens stay calm and scannable.
3. **Aesthetic & Native Theme Integration**: High-restraint modern IDE density (Cursor / Zed / OpenCode benchmark) derived 100% from native VS Code `--vscode-*` variables across Dark, Light, and High Contrast themes.
4. **Typography Scale**: Keep `t3-sidebar.fontSizeInterface` default `16` intact for scaling compatibility, while recalibrating the relative `rem` ramp:
   - Sidebar row title: `0.78rem` (~12.5px at 16px root)
   - Secondary metadata / pills: `0.6875rem` (~11px)
   - Section eyebrows / counts: `0.65rem` (~10.5px)
   - Conversation body prose: `0.84rem` (~13.5px)
5. **Component Foundation**: `@base-ui/react` headless primitives (Popover, Menu, Dialog, Tooltip, Tabs, Collapsible) + unified `<UiIcon strokeWidth={1.5} />` (`lucide-react`, 14px/15px optical tiers) + Tailwind v4 + clean modular CSS.
6. **Full Localization (`en` / `zh-CN`)**: Complete coverage across all Webview surfaces, secondary panels, VS Code manifest (`package.nls*.json`), and host prompts/notifications.
7. **Testing & Protected Behavior**: Keep native composer undo (`Ctrl+Z` / `Ctrl+Y` across typing, paste, quotes, references, and takeover) and all functional tests 100% intact. Update legacy layout-pixel assertions in `verify-ui.mjs` / `verify-views.ts` to validate the new design system.

## Milestones

- **M1 — Foundation**: Install `@base-ui/react`, build `src/webview/ui/` primitives, create `src/webview/styles/design-system.css` tokens & typography scale, and expand `src/shared/i18n.ts` for full `en`/`zh-CN` coverage.
- **M2 — Sidebar Full Rewrite**: Rewrite `SidebarView` (segmented top bar + 28px single-line bottom status bar with upward Popover panels for Machines and Account & Usage), rewrite `ThreadList` (borderless compact two-line ~44px rows with glow status dots, single high-priority subtitle, hover actions, and inline collapsible Active/Settled/Archive groups), and align `WorktreeList`, `ScheduledTaskList`, and `ServerSetup`. Pause for real dark/light screenshot review.
- **M3 — Conversation & Composer Full Rewrite**: Rewrite `ChatView` minimal header, `TranscriptView` typography and bubbles, `WorkLog` single-line timeline, `PendingRequests` high-priority approval/question cards, `TurnChanges` floating review strip, three-layer `Composer` card (strictly preserving native textarea undo), and secondary dialogs/menus (`SessionFind`, `RestorePreview`, `ThreadActionsMenu`, PR/Guest).
- **M4 — Legacy CSS Removal, Test Alignment & Packaging**: Remove legacy `tokens.css` & `sidebar-chat.css`, update legacy UI geometry tests, pass full `pnpm check:all`, independent regression review, real VS Code isolated `--undo-only` gate, and build final VSIX under `target-installer/`.
