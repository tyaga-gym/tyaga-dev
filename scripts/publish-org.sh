#!/usr/bin/env bash
set -euo pipefail

# Publishes all 6 local polyrepos into a GitHub Organization.
# Note: GitHub.com requires creating the organization manually in the browser UI first
# (https://github.com/account/organizations/new), because @tyaga is already taken by another user.
#
# Usage:
#   ./scripts/publish-org.sh --dry-run
#   TYAGA_ORG=tyaga-gym VISIBILITY=private ./scripts/publish-org.sh --execute

ORG="${TYAGA_ORG:-tyaga-gym}"
VISIBILITY="${VISIBILITY:-private}"
MODE="dry-run"

if [[ "${1:-}" == "--execute" ]]; then
  MODE="execute"
elif [[ "${1:-}" != "" && "${1:-}" != "--dry-run" ]]; then
  echo "Usage: $0 [--dry-run|--execute]" >&2
  exit 2
fi

if [[ "$VISIBILITY" != "private" && "$VISIBILITY" != "public" && "$VISIBILITY" != "internal" ]]; then
  echo "ERROR: VISIBILITY must be private, public, or internal (got '${VISIBILITY}')." >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ECO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
LOCK_FILE="${SCRIPT_DIR}/repos.lock.json"

run_cmd() {
  if [[ "$MODE" == "dry-run" ]]; then
    printf '[dry-run]'
    printf ' %q' "$@"
    printf '\n'
  else
    "$@"
  fi
}

if [[ "$MODE" == "execute" ]]; then
  if ! gh api "orgs/${ORG}" >/dev/null 2>&1; then
    echo "ERROR: GitHub Organization '${ORG}' does not exist (or your token cannot see it)." >&2
    echo "Create it first at https://github.com/account/organizations/new and re-run." >&2
    exit 1
  fi
fi

DIRTY_REPOS=()
while IFS=$'\t' read -r repo desc; do
  dir="${ECO_DIR}/${repo}"
  if [[ ! -d "${dir}/.git" ]]; then
    echo "ERROR: missing git repository at ${dir}" >&2
    exit 1
  fi
  if [[ -n "$(git -C "${dir}" status --porcelain)" ]]; then
    DIRTY_REPOS+=("${repo}")
  fi
done < <(node -e '
const fs = require("node:fs");
const lock = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
for (const r of lock.repos) console.log(`${r.name}\t${r.description}`);
' "$LOCK_FILE")

if [[ ${#DIRTY_REPOS[@]} -gt 0 ]]; then
  if [[ "$MODE" == "execute" ]]; then
    echo "ERROR: refusing to push while repos have uncommitted/untracked changes: ${DIRTY_REPOS[*]}" >&2
    echo "Review and commit (or clean) each repo before running --execute." >&2
    exit 1
  else
    echo "WARNING: uncommitted/untracked changes present in: ${DIRTY_REPOS[*]}" >&2
  fi
fi

while IFS=$'\t' read -r repo desc; do
  dir="${ECO_DIR}/${repo}"
  if [[ "$MODE" == "execute" ]]; then
    if ! gh repo view "${ORG}/${repo}" >/dev/null 2>&1; then
      run_cmd gh repo create "${ORG}/${repo}" "--${VISIBILITY}" --description "${desc}" --disable-wiki
    else
      echo "OK (remote exists): ${ORG}/${repo}"
    fi
  else
    run_cmd gh repo create "${ORG}/${repo}" "--${VISIBILITY}" --description "${desc}" --disable-wiki
  fi
  if git -C "${dir}" remote get-url origin >/dev/null 2>&1; then
    run_cmd git -C "${dir}" remote set-url origin "https://github.com/${ORG}/${repo}.git"
  else
    run_cmd git -C "${dir}" remote add origin "https://github.com/${ORG}/${repo}.git"
  fi
  run_cmd git -C "${dir}" push -u origin main
done < <(node -e '
const fs = require("node:fs");
const lock = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
for (const r of lock.repos) console.log(`${r.name}\t${r.description}`);
' "$LOCK_FILE")

cat <<EOF

Next manual steps after --execute:
1. Enable branch protection on 'main' for all 6 repos in https://github.com/organizations/${ORG}/settings/rules
2. Private-repo CI token (only needed while repos are private):
   Reusable workflows check out sibling repos (tyaga-core, tyaga-api) using
   secrets.ORG_READ_TOKEN || github.token. Add a fine-grained read-only ORG_READ_TOKEN
   secret at the org level (or make the repos public for zero-secret checkout).
3. Copy Android signing secrets into ${ORG}/tyaga-app:
   TYAGA_KEYSTORE_BASE64, TYAGA_KEYSTORE_PASSWORD, TYAGA_KEY_ALIAS, TYAGA_KEY_PASSWORD
   and variables TYAGA_SIGNING_CERT_SHA256 + VITE_CLOUD_URL.
4. Configure Cloudflare Environments (staging/production) in ${ORG}/tyaga-api.
5. Only after porting/confirming any remaining work in local tyaga/ and verifying live
   releases from ${ORG}, archive the legacy monolith (note open issue #29 first):
   gh repo archive princeofscale/tyaga --yes
EOF
