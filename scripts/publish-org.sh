#!/usr/bin/env bash
set -euo pipefail

# Publishes all 6 local polyrepos into a GitHub Organization.
# Note: GitHub.com requires creating the organization manually in the browser UI first
# (https://github.com/account/organizations/new), because @tyaga is already taken by another user.
#
# Usage:
#   ./scripts/publish-org.sh --dry-run
#   TYAGA_ORG=tyaga-app VISIBILITY=private ./scripts/publish-org.sh --execute

ORG="${TYAGA_ORG:-tyaga-app}"
VISIBILITY="${VISIBILITY:-private}"
MODE="dry-run"

if [[ "${1:-}" == "--execute" ]]; then
  MODE="execute"
elif [[ "${1:-}" != "" && "${1:-}" != "--dry-run" ]]; then
  echo "Usage: $0 [--dry-run|--execute]" >&2
  exit 2
fi

SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
ECO_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
LOCK_FILE="${SCRIPT_DIR}/repos.lock.json"

run() {
  if [[ "$MODE" == "dry-run" ]]; then
    printf '[dry-run] %s\n' "$*"
  else
    eval "$@"
  fi
}

if [[ "$MODE" == "execute" ]]; then
  if ! gh api "orgs/${ORG}" >/dev/null 2>&1; then
    echo "ERROR: GitHub Organization '${ORG}' does not exist (or your token cannot see it)." >&2
    echo "Create it first at https://github.com/account/organizations/new and re-run." >&2
    exit 1
  fi
fi

node -e '
const fs = require("node:fs");
const lock = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
for (const r of lock.repos) console.log(`${r.name}\t${r.description}`);
' "$LOCK_FILE" | while IFS=$'\t' read -r repo desc; do
  dir="${ECO_DIR}/${repo}"
  if [[ ! -d "${dir}/.git" ]]; then
    echo "ERROR: missing git repository at ${dir}" >&2
    exit 1
  fi
  flag="--${VISIBILITY}"
  run "gh repo create '${ORG}/${repo}' ${flag} --description '${desc}' --disable-wiki || true"
  run "git -C '${dir}' remote remove origin 2>/dev/null || true"
  run "git -C '${dir}' remote add origin 'https://github.com/${ORG}/${repo}.git'"
  run "git -C '${dir}' push -u origin main"
done

cat <<EOF

Next manual steps after --execute:
1. Enable branch protection on 'main' for all 6 repos in https://github.com/organizations/${ORG}/settings/rules
2. Configure GitHub Packages read access / PACKAGES_TOKEN secret if repos are private.
3. Copy Android signing secrets into ${ORG}/tyaga-app:
   TYAGA_KEYSTORE_BASE64, TYAGA_KEYSTORE_PASSWORD, TYAGA_KEY_ALIAS, TYAGA_KEY_PASSWORD
   and variable TYAGA_SIGNING_CERT_SHA256 + VITE_CLOUD_URL.
4. Configure Cloudflare Environments (staging/production) in ${ORG}/tyaga-api.
5. Only after verifying live releases from ${ORG}, archive the legacy monolith:
   gh repo archive princeofscale/tyaga --yes
EOF
