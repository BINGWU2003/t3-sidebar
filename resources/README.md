# T3 Sidebar assets

The extension listing uses a cyan T3 mark on an indigo tile. The activity bar, light and dark editor tabs, empty chat, connection setup and assistant headers use monochrome versions of the same [T3 Sidebar mark](../src/webview/components/T3SidebarIcon.tsx).

Run `node --import tsx scripts/build-brand-icons.tsx` with a local Chromium browser to regenerate the checked-in PNG and three SVGs. Set `CHROMIUM_PATH` if the browser is outside the standard locations.

`provider-codex.svg` and `provider-claude.svg` reuse the small provider marks from T3 Code’s `apps/web/src/components/Icons.tsx`. The upstream MIT notice is retained in `vendor/LICENSE.t3code`. The Kimi initial and generic provider mark are local drawings. React renders these paths at 12px in session rows.

`provider-icons.woff` contains those four marks for native status-bar and Quick Pick icons. Normal builds use the checked-in font. To regenerate after changing the SVGs, install FontTools in a temporary environment and run `python3 scripts/build-provider-icons.py`; generation was verified with FontTools 4.60.1. The VSIX contains the compiled font, activity icon, extension PNG and tab SVGs.
