# Obtura para macOS

Obtura é o app de câmera profissional Android, laboratório RAW com receitas de filmes e câmeras clássicas, escola prática de fotografia e Companion Rust exclusivo na malha Tailscale / Headscale.

No macOS, o **Obtura.app** é o Darkroom nativo (SwiftUI + AppKit) que usa o **Companion Rust embutido** para revelação RAW, análise fotográfica, desfoque por profundidade, receitas, pareamento e biblioteca.

## Como usar

1. Abra `Obtura.app`.
2. Se já existir um Companion ativo em `127.0.0.1:4600`, o app se conecta a ele. Caso contrário, inicia automaticamente o `obtura-server` embutido usando os dados em `~/Library/Application Support/Obtura/data`.
3. Use **Parear** (⇧⌘P) para gerar o QR de Pareamento v2 e aprovar o Galaxy S24 com os 6 dígitos exibidos no aparelho.
4. Na **Mesa de Luz**, selecione uma captura para inspecionar metadados, revelar no Motor RAW Rust, analisar a composição e exportar Foto, `.DNG` ou `.XMP`.

## Tailnet e privacidade

O Companion escuta apenas em `127.0.0.1:4600`. Para acessar pela malha, publique com `tailscale serve --bg --https=8600 http://127.0.0.1:4600` (ou use o `deploy/tailscale-serve.sh` do repositório) e informe a origem em `OBTURA_PUBLIC_URLS` ou no arquivo `~/Library/Application Support/Obtura/public_url`. Nada é enviado para serviços externos por padrão.

## Licença

GNU AGPL-3.0-or-later · Copyright (c) 2026 Diego Barreto.
Consulte `LICENSE` e `THIRD-PARTY-NOTICES.md` no pacote.
