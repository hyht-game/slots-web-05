#!/usr/bin/env bash
set -e

echo "Cloudflare Pages branch: ${CF_PAGES_BRANCH:-<not set>}"

case "${CF_PAGES_BRANCH:-}" in
  main)
    echo "Building production environment"
    npm run build:cloudflare:prod
    ;;
  dev)
    echo "Building development environment"
    npm run build:cloudflare:dev
    ;;
  *)
    echo "Unsupported deployment branch: ${CF_PAGES_BRANCH:-<not set>}"
    exit 1
    ;;
esac
