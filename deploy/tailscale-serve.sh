#!/usr/bin/env bash
set -euo pipefail

# Expõe o Obtura Companion exclusivamente dentro da sua tailnet via Tailscale Serve.
# Lê o DNS dinamicamente via `tailscale status --json` (sem hardcode de *.ts.net).

TAILNET_PORT="${OBTURA_TAILNET_PORT:-8600}"
LOCAL_PORT="${OBTURA_LOCAL_PORT:-4600}"

get_dns_name() {
  tailscale status --json | node -e '
    const fs = require("node:fs");
    const status = JSON.parse(fs.readFileSync(0, "utf8"));
    const raw = status?.Self?.DNSName || "";
    console.log(raw.replace(/\.$/, ""));
  '
}

if [[ "${1:-}" == "--print-url" ]]; then
  DNS_NAME="$(get_dns_name)"
  if [[ -z "$DNS_NAME" ]]; then
    echo "Erro: não foi possível detectar Self.DNSName no tailscale status --json" >&2
    exit 1
  fi
  echo "https://${DNS_NAME}:${TAILNET_PORT}"
  exit 0
fi

tailscale serve --bg --https="${TAILNET_PORT}" "http://127.0.0.1:${LOCAL_PORT}"
DNS_NAME="$(get_dns_name || true)"
echo "Obtura Companion publicado na tailnet em https://${DNS_NAME:-<seu-no>}:${TAILNET_PORT} -> http://127.0.0.1:${LOCAL_PORT}"
