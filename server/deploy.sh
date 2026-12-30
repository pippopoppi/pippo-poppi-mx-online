#!/usr/bin/env bash
# Deploy the race server. Credentials live outside the repo in
# ~/.config/pippopoppi/cloudflare.env (CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID).
set -euo pipefail
cd "$(dirname "$0")"
. ~/.config/pippopoppi/cloudflare.env
npx -y wrangler@3 deploy
rm -rf .wrangler   # temporary files with local paths
