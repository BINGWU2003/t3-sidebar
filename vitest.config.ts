import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    include: ['src/webview/**/*.test.tsx'],
    setupFiles: ['./src/webview/setupTests.ts'],
    clearMocks: true,
    restoreMocks: true,
  },
})
