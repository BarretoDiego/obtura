# Política de Segurança — Obtura

- Todo o tráfego de sincronização entre o aplicativo Android e o Obtura Companion trafega exclusivamente pela rede privada do usuário (Tailscale / Headscale + Caddy) ou loopback local (`127.0.0.1`).
- Tokens de aparelho são emitidos individualmente via Pareamento v2 (HMAC-SHA256 com confirmação de 6 dígitos) e gravados no servidor somente como hash SHA-256 em `devices.json` (`0600`).
- Nenhum segredo, URL pessoal de tailnet ou credencial OAuth é embutido no código-fonte público ou em artefatos de build.
- Para reportar vulnerabilidades, abra um relato privado para Diego Barreto (`BarretoDiego`).
