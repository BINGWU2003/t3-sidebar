import { defineConfig } from 'tsdown'

// Extension host bundle. ESM ("type": "module"); `vscode` is provided by the
// host at runtime. Bundle the SDK and the Node 20 WebSocket fallback.
export default defineConfig({
  entry: { extension: 'src/extension.ts' },
  format: ['esm'],
  target: 'node20',
  outDir: 'dist',
  clean: false,
  sourcemap: true,
  platform: 'node',
  shims: true,
  // VS Code must load compiled code,
  // without depending on pnpm symlinks or Node's TypeScript loader.
  deps: {
    neverBundle: ['vscode'],
    alwaysBundle: [/^(?!vscode$|node:)[^./]/],
    onlyImport: ['vscode'],
    onlyBundle: false,
  },
})
