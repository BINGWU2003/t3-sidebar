import type { Configuration } from 'lint-staged'
const format = 'oxfmt --write --no-error-on-unmatched-pattern'
export default {
  '*.{js,mjs,cjs,ts,tsx,jsx,cts,mts}': ['oxlint --fix --no-error-on-unmatched-pattern', format],
  '*.{json,jsonc,md,css,yaml,yml}': format,
} satisfies Configuration
