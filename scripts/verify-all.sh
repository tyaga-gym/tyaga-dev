#!/usr/bin/env bash
set -euo pipefail

ECO_DIR="$(cd "$(dirname "$0")/../.." && pwd)"

echo "=== 1/5 tyaga-core ==="
(cd "${ECO_DIR}/tyaga-core" && npm run check:migrations && npm run check:deps && npm run lint && npm run typecheck && npm run typecheck:tests && npm test)

echo "=== 2/5 tyaga-verified-core (Rust worker + Go shim + HTTP diff + Lean 4 proofs) ==="
(cd "${ECO_DIR}/tyaga-verified-core" && \
  cargo fmt --manifest-path worker/Cargo.toml --all -- --check && \
  cargo test --manifest-path worker/Cargo.toml --locked && \
  cargo build --manifest-path worker/Cargo.toml --release --locked && \
  (cd shim && go vet ./... && go test -race ./... && go build -o ../bin/tyaga-verifier-shim .) && \
  node tests/diff/run.ts)

if command -v lake >/dev/null 2>&1 || [ -x "${HOME}/.elan/bin/lake" ]; then
  PATH="${HOME}/.elan/bin:${PATH}"
  (cd "${ECO_DIR}/tyaga-verified-core/lean" && lake build && lake env lean TyagaVerifier/Theorems.lean && lake env lean TyagaVerifier/PeriodizationTheorems.lean)
  (cd "${ECO_DIR}/tyaga-verified-core" && node tests/diff/lean-oracle.ts --require-ts)
else
  echo "SKIP: lake not installed locally (Lean 4 proofs run in CI)."
fi

echo "=== 3/5 tyaga-api ==="
(cd "${ECO_DIR}/tyaga-api" && npm run check:deps && npm run lint && npm run typecheck && npm run typecheck:tests && npm run build && npm test)

echo "=== 4/5 tyaga-app ==="
(cd "${ECO_DIR}/tyaga-app" && npm run check:deps && npm run lint && npm run typecheck && npm run typecheck:tests && npm test && npm run build)

echo "=== 5/5 end-to-end API <-> Go shim <-> Rust worker smoke ==="
"${ECO_DIR}/tyaga-api/node_modules/.bin/tsx" "${ECO_DIR}/tyaga-dev/scripts/smoke-api-verifier.mjs"

echo "ALL ECOSYSTEM CHECKS PASSED."
