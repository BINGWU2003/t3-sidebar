#!/usr/bin/env bash
set -euo pipefail
: "${T3CODE_HOME:?Missing isolated home}"
export CODEX_HOME
CODEX_HOME=$(mktemp -d)
install -m 755 scripts/undo-provider.mjs "$CODEX_HOME/codex"
# Both the fixture and VS Code invoke t3 pair by name. Use the same CLI as serve.
export PATH="$CODEX_HOME:$RUNNER_TEMP/cli:$PATH"
[[ $(command -v t3) == "$RUNNER_TEMP/cli/t3" ]] || { echo "Isolated T3 CLI unavailable" >&2; exit 1; }
export T3_VSCODE_TEST_MODEL=undo-fixture
start() {
  t3 serve --base-dir "$T3CODE_HOME" --host 127.0.0.1 --port 47777 --no-browser &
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
trap stop EXIT
start
pnpm exec tsx scripts/prepare-rich-fixture.ts --base-dir "$T3CODE_HOME"
stop
pnpm exec tsx scripts/prepare-rich-fixture.ts --base-dir "$T3CODE_HOME" --seed
start
node scripts/verify-edh.mjs --base-dir "$T3CODE_HOME" --undo-only
test -s "$CODEX_HOME/undo-turns.log"
