#!/usr/bin/env bash
set -euo pipefail
: "${CODEX_API_KEY:?Set T3_TEST_OPENAI_API_KEY for isolated native checks}"
: "${T3CODE_HOME:?Missing isolated home}"
export CODEX_HOME
CODEX_HOME=$(mktemp -d)
printf '%s' "$CODEX_API_KEY" | codex login --with-api-key
unset CODEX_API_KEY
start() {
  "$RUNNER_TEMP/cli/t3" serve --base-dir "$T3CODE_HOME" --host 127.0.0.1 --port 47777 --no-browser &
  pid=$!
  for _ in {1..60}; do
    kill -0 "$pid"
    if [[ -s "$T3CODE_HOME/userdata/server-runtime.json" ]] && curl -s -o /dev/null http://127.0.0.1:47777; then
      sleep 5
      return
    fi
    sleep 1
  done
  return 1
}
stop() {
  if [[ -n "${pid:-}" ]]; then
    kill "$pid" || true
    wait "$pid" || true
    pid=
  fi
}
trap 'stop; codex logout' EXIT
start
pnpm exec tsx scripts/prepare-rich-fixture.ts --base-dir "$T3CODE_HOME"
stop
pnpm exec tsx scripts/prepare-rich-fixture.ts --base-dir "$T3CODE_HOME" --seed
start
node scripts/verify-edh.mjs --base-dir "$T3CODE_HOME" --undo-only
