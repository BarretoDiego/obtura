#!/bin/bash
set -euo pipefail
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH:-}"
RES="$(cd "$(dirname "$0")" && pwd)"
BASE="$HOME/Library/Application Support/Obtura"
DATA="$BASE/data"
export OBTURA_WEB_DIR="$RES/web"
export OBTURA_DATA_DIR="${OBTURA_DATA_DIR:-$DATA}"
export OBTURA_BIND="${OBTURA_BIND:-127.0.0.1:4600}"
export DEMO_MODE="${DEMO_MODE:-0}"
if [ -z "${OBTURA_PUBLIC_URLS:-}" ]; then
  TS="$(command -v tailscale || true)"
  PY="$(command -v python3 || true)"
  if [ -n "$TS" ] && [ -n "$PY" ]; then
    DNS="$("$TS" status --json 2>/dev/null | "$PY" -c 'import sys,json; d=json.load(sys.stdin); print((d.get("Self") or {}).get("DNSName","").rstrip("."))' 2>/dev/null || true)"
    if [ -n "$DNS" ]; then export OBTURA_PUBLIC_URLS="https://${DNS}:8600"; fi
  fi
fi
if [ -z "${OBTURA_PUBLIC_URLS:-}" ] && [ -f "$BASE/public_url" ]; then
  export OBTURA_PUBLIC_URLS="$(cat "$BASE/public_url")"
fi
mkdir -p "$OBTURA_DATA_DIR"
exec "$RES/obtura-server"
