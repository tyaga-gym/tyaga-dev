.PHONY: doctor bootstrap up up-verifier up-node test verify-diff smoke-verifier publish-dry-run

doctor:
	@echo "=== Tyaga Ecosystem Doctor ==="
	@command -v git >/dev/null && git --version || echo "MISSING: git"
	@command -v gh >/dev/null && gh --version | head -n 1 || echo "MISSING: gh"
	@command -v node >/dev/null && node --version || echo "MISSING: node (need v24)"
	@command -v cargo >/dev/null && cargo --version || echo "MISSING: cargo (needed for verifier worker)"
	@command -v rustc >/dev/null && rustc --version || echo "MISSING: rustc (needed for verifier worker)"
	@command -v go >/dev/null && go version || echo "MISSING: go (needed for verifier shim)"
	@(command -v lake >/dev/null && lake --version) || ([ -x "$$HOME/.elan/bin/lake" ] && "$$HOME/.elan/bin/lake" --version) || echo "OPTIONAL MISSING: lake (Lean 4 proofs)"
	@command -v docker >/dev/null && docker --version || echo "OPTIONAL MISSING: docker"
	@command -v git-filter-repo >/dev/null && git-filter-repo --version || echo "OPTIONAL MISSING: git-filter-repo"

bootstrap:
	./scripts/bootstrap.sh

up:
	docker compose up

up-verifier:
	VERIFIER_MODE=shadow docker compose --profile verifier up --build

up-node:
	@echo "Starting API (:8787) and Web (:5173) without Docker..."
	(cd ../tyaga-api && npm run preview:server) & (cd ../tyaga-app && npm run dev) & wait

test:
	./scripts/verify-all.sh

verify-diff:
	(cd ../tyaga-verified-core && cargo fmt --manifest-path worker/Cargo.toml --all -- --check && cargo test --manifest-path worker/Cargo.toml --locked && cargo build --manifest-path worker/Cargo.toml --release --locked && (cd shim && go vet ./... && go test -race ./... && go build -o ../bin/tyaga-verifier-shim .) && node tests/diff/run.ts)

smoke-verifier:
	../tyaga-api/node_modules/.bin/tsx scripts/smoke-api-verifier.mjs

publish-dry-run:
	./scripts/publish-org.sh --dry-run
