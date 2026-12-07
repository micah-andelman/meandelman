#!/usr/bin/env bash
# Build dist/ and deploy to Cloudflare Pages (meandelman.com) from this machine.
# Pushing to master does the same thing through .github/workflows/deploy.yml,
# so this is only needed for a manual deploy.
set -euo pipefail
cd "$(dirname "$0")"
./build.sh
"$(command -v python3 || command -v python)" check.py
npx wrangler pages deploy dist --project-name meandelman --branch main --commit-dirty=true
