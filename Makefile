.PHONY: doctor bootstrap up up-rattle up-node test verify-diff publish-dry-run

doctor:
	@echo "=== Tyaga Ecosystem Doctor ==="
	@command -v git >/dev/null && git --version || echo "MISSING: git"
	@command -v gh >/dev/null && gh --version | head -n 1 || echo "MISSING: gh"
	@command -v node >/dev/null && node --version || echo "MISSING: node (need v24)"
	@command -v go >/dev/null && go version || echo "MISSING: go (optional, for shim)"
	@command -v docker >/dev/null && docker --version || echo "OPTIONAL MISSING: docker"
	@command -v git-filter-repo >/dev/null && git-filter-repo --version || echo "OPTIONAL MISSING: git-filter-repo"

bootstrap:
	./scripts/bootstrap.sh

up:
	docker compose up

up-rattle:
	VERIFIER_MODE=shadow docker compose --profile rattle up --build

up-node:
	@echo "Starting API (:8787) and Web (:5173) without Docker..."
	(cd ../tyaga-api && npm run preview:server) & (cd ../tyaga-app && npm run dev) & wait

test:
	./scripts/verify-all.sh

verify-diff:
	(cd ../tyaga-verified-core && (cd shim && go build -o ../bin/tyaga-verifier-shim .) && node --experimental-strip-types tests/diff/run.ts)

publish-dry-run:
	./scripts/publish-org.sh --dry-run
