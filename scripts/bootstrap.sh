#!/usr/bin/env bash
set -euo pipefail

ORG="${TYAGA_ORG:-tyaga-gym}"
LOCK_FILE="$(cd "$(dirname "$0")/.." && pwd)/repos.lock.json"
ECO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"

echo "Bootstrapping @${ORG} ecosystem in ${ECO_DIR}"
node -e '
const fs = require("node:fs");
const lock = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
for (const r of lock.repos) console.log(r.name);
' "$LOCK_FILE" | while read -r repo; do
  if [[ "$repo" == "tyaga-dev" ]]; then
    continue
  fi
  target="${ECO_DIR}/${repo}"
  if [[ -d "$target/.git" ]]; then
    echo "OK (exists): $target"
  else
    echo "Cloning https://github.com/${ORG}/${repo}.git -> $target"
    git clone "https://github.com/${ORG}/${repo}.git" "$target"
  fi
done

echo "Installing local dependencies in order: core -> api -> app"
(cd "${ECO_DIR}/tyaga-core" && npm ci)
(cd "${ECO_DIR}/tyaga-api" && npm ci)
(cd "${ECO_DIR}/tyaga-app" && npm ci)

if command -v cargo >/dev/null 2>&1; then
  echo "Building Rust wire-v1 verifier worker..."
  cargo build --manifest-path "${ECO_DIR}/tyaga-verified-core/worker/Cargo.toml" --release --locked
else
  echo "WARNING: cargo not found; skipping Rust worker build (required to run Go shim)." >&2
fi

if command -v go >/dev/null 2>&1; then
  echo "Building Go HTTP verifier shim..."
  (cd "${ECO_DIR}/tyaga-verified-core/shim" && go build -o ../bin/tyaga-verifier-shim .)
else
  echo "WARNING: go not found; skipping Go shim build." >&2
fi

if [[ -f "${ECO_DIR}/agents/AGENTS.md" ]]; then
  ln -sfn agents/AGENTS.md "${ECO_DIR}/AGENTS.md"
  echo "Linked ${ECO_DIR}/AGENTS.md -> agents/AGENTS.md"
fi

echo "Bootstrap complete."
