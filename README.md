# Obtura — SelfStream Hub

**Obtura** (`org.selfstream.obtura`) é o aplicativo de câmera profissional Android (com foco inicial no **Samsung Galaxy S24**, expansível para outros aparelhos), **laboratório RAW com receitas fiéis de câmeras e filmes clássicos**, **escola prática do zero ao profissional** (120 micro-aulas + 24 missões relâmpago + atlas de 530 localidades em São Paulo, Litoral, Interior e Brasil) e **servidor Companion em Rust** exclusivo na sua malha **Tailscale / Headscale**.

## Arquitetura

```text
apps/obtura/
├── app/                         # React Native + Expo (Android nativo + Expo Web)
│   ├── modules/obtura-camera/   # Bridge nativa Kotlin Android Camera2 API (RAW DNG, Dual-Cam, Telemetria)
│   ├── modules/obtura-system/   # Câmera Padrão Android, 3 Widgets, Quick Tile, Botão Volume/S Pen, WorkManager
│   ├── plugins/                 # Expo Config Plugin (intents STILL_IMAGE_CAMERA, Lockscreen, Shortcuts)
│   └── src/
│       ├── raw/                 # Pipeline RAW não-destrutivo + 35 receitas clássicas + slots C1–C3/U1–U3
│       ├── learning/            # 120 micro-aulas, 24 missões relâmpago, Coach ao Vivo, Crítica e Atlas 530 locais
│       ├── sync/                # Pareamento v2 (HMAC-SHA256 vetor 625877), cliente Companion e sidecar .XMP
│       ├── components/          # Visor Ótico, Roda Mecânica Tátil, Histograma SVG, Widgets 3D
│       └── screens/             # Visor Pro · Lab RAW · Academia & Atlas · Rolo & Metadados · Sistema & Sync
├── server/                      # Companion Server + Motor RAW nativo em Rust (axum + selfstream-kit)
├── macos/                       # Obtura.app nativo para macOS (SwiftUI + AppKit, Companion Rust embutido)
├── web/                         # Darkroom Desktop Companion Web PWA (Mesa de Luz SSE + Motor RAW Rust)
├── deploy/                      # tailscale-serve.sh (:8600 -> 127.0.0.1:4600) e Caddyfile Headscale
└── docs/ui-study.md             # Estudo de interfaces e ergonomia (Leica / Halide / Ricoh GR)
```

## Principais Recursos

1. **Controle Hardware Galaxy S24 (Bridge Nativa Camera2)**
   - Acesso direto às lentes físicas (`0.6x 13mm UW`, `1x 24mm 50MP`, `3x 69mm Tele`, `Front 26mm`), `CONTROL_AE_MODE_OFF` (ISO + obturador manuais), `CONTROL_AF_MODE_OFF` (foco em dioptrias + **Snap Focus hiperfocal**), balanço de branco em Kelvin/RGB, **RAW DNG 12/16-bit** via `DngCreator`, **AEB Bracketing**, **Câmeras Paralelas (Dual-Cam)** (`concurrentCameraIds` + multi-câmera lógica) e telemetria off-UI em C++ NEON (`~2x` mais rápida) de histograma RGB/Luma, Zebra e Focus Peaking.
   - **Visor ao vivo nativo**: o look selecionado recebe uma prévia simplificada em tempo real no stream Camera2, com troca visual imediata de lente/dual-cam (PiP nativo) e guias de composição SVG no Android.
   - **Interface progressiva**: níveis *Simples / Guiado / Pro* no visor e seções recolhíveis no restante do app para manter a experiência limpa sem esconder recursos avançados.
2. **Integração Completa com Android OS**
   - **Câmera padrão do sistema** (`STILL_IMAGE_CAMERA`, `STILL_IMAGE_CAMERA_SECURE`, `IMAGE_CAPTURE` com `EXTRA_OUTPUT`, abertura na tela de bloqueio / duplo toque no botão lateral).
   - **3 Widgets de tela inicial** (Disparo Rápido 4×2, Missão & Luz SP NOAA 4×2, Obturador Compacto 2×1), **Quick Settings Tile** (*Obtura Snap*), **App Shortcuts**, disparo pelo **Botão de Volume / S Pen**, háptica mecânica, `MediaStore` + EXIF completo e sincronização em segundo plano via `WorkManager`.
3. **Motor RAW & Receitas de Câmeras/Filmes Clássicos (App + Rust)**
   - 35 receitas inspiradas em filmes, câmeras e acabamentos ópticos (**Ricoh GR Positive Film**, **Ricoh GR Hi-Contrast B&W**, **Leica M11 Monochrom**, **CineStill 800T com Halation & Pro-Mist Bloom**, **Fuji Classic Chrome**, **Fuji Classic Neg.**, **Kodak Portra 400**, **Kodak Tri-X 400**, **Fuji Velvia 50**, **Hasselblad HNCS**, **Sensor DNG Neutro**) + criação e sincronização de receitas customizadas em slots `C1–C3` / `U1–U3`.
4. **Academia do Zero ao Profissional & Atlas de 530 Localidades**
   - **120 micro-aulas** em 10 patentes progressivas, **24 missões relâmpago (5–15 min)**, **18 aulas aprofundadas com quiz**, **Laboratório Ótico Hiperfocal**, **Coach ao Vivo** no visor e **530 localidades reais** (200 SP Capital, 100 Litoral SP, 100 Interior SP & Serras, 10 Entorno SP, 120 Brasil) com estilos, composição, preset de 1 toque e check-in de portfólio.
   - **Guia visual por localidade**: cada local do Atlas traz uma cena de demonstração como referência de composição, não um registro do local, com guia de composição sobreposto, o que focar, pontos de atenção, 3 ângulos para tentar com lente sugerida, luz ideal e checklist de disparo.
5. **Metadados Completos + Companion Rust + Ponte Revela / Google Fotos**
   - Metadados enriquecidos (EXIF, ótica/DOF/EV100, GPS/bússola/inclinação/fase solar, harmonia de cor, IPTC) e exportação de sidecar **`.xmp`** (`GET /v1/captures/{id}/xmp`).
   - Exclusivo na malha Tailscale/Headscale (`127.0.0.1:4600` → Tailnet `:8600`), Pareamento v2 (`HMAC-SHA256`, tokens SHA-256 individuais), deduplicação SHA-256, SSE em tempo real e ponte opcional para **Revela Photos Inbox / Google Fotos**.
   - **Análise fotográfica instantânea** no Companion (`POST /v1/captures/{id}/analyze`): estatísticas reais da imagem (luminância, clipping, contraste, saturação, nitidez, ruído, dominante de cor), veredito, pontos fortes, melhorias, dicas e ajustes RAW sugeridos que podem ser aplicados direto no Lab RAW — em dezenas de milissegundos no binário release.

## Escolher uma receita

No **Lab**, use os filtros Retrato, Rua, Paisagem, Baixa luz, P&B e Texturas. Cada receita mostra a referência e uma situação de luz ou assunto em que vale tentar. Compare com o original, ajuste a aparência e salve uma cópia ou uma receita sua.

A biblioteca tem 35 pontos de partida. Entre as novas opções estão Pro 400H, Astia e Portra 160 para retratos, Ektar e Provia para paisagens, Vision3 500T para baixa luz e HP5 Plus, T-Max e Delta 3200 em P&B. As texturas incluem difusão em altas luzes, vinheta óptica, grão médio e grão grosso.

As receitas são interpretações do Obtura. O visual depende do sensor e da luz. A prévia ao vivo usa efeitos simplificados enquanto o Lab e o Companion processam a imagem após a captura.

## Código aberto e downloads

O Obtura é open source sob [GNU AGPL-3.0-or-later](LICENSE), parte do [SelfStream Hub](https://selfsuite.diegobarreto.dev). A página do app na suíte está em [selfsuite.diegobarreto.dev/apps/obtura](https://selfsuite.diegobarreto.dev/apps/obtura) e as versões publicadas ficam em [github.com/BarretoDiego/obtura/releases](https://github.com/BarretoDiego/obtura/releases).

### Android (APK)

O APK ARM64 é voltado para Android 11 ou superior. As builds de QA/release do GitHub usam a assinatura de desenvolvimento do Gradle (chave de debug); para distribuir por conta própria, gere e guarde sua própria chave de release.

### macOS (app nativo)

Baixe `obtura-macos-arm64.dmg` (ou `Obtura-0.1.0.dmg`) na página de releases e arraste o `Obtura.app` para Aplicativos. O app é **nativo** (SwiftUI + AppKit), sem webview/Chrome, e já inclui o Companion e o Motor RAW em Rust:

- Interface nativa com Mesa de Luz, filtros, histograma, análise fotográfica, laboratório RAW com receitas, desfoque por profundidade, metadados, exportação e Pareamento v2 com QR real.
- Ao abrir, usa o Companion em `127.0.0.1:4600`; se ele não estiver ativo, inicia o `obtura-server` embutido com os dados em `~/Library/Application Support/Obtura/data`.
- Para compilar localmente: `cd macos && ./build.sh --install`.

### Companion (Linux x64 e macOS arm64 em modo headless)

Baixe `obtura-linux-amd64.tar.gz` ou `obtura-macos-arm64.tar.gz` na página de releases, extraia e execute:

```bash
tar -xzf obtura-linux-amd64.tar.gz   # ou obtura-macos-arm64.tar.gz
cd obtura-companion
./run.sh                              # sobe o Companion em http://127.0.0.1:4600
```

O script `run.sh` define `OBTURA_WEB_DIR=./web` e inicia o motor RAW + Darkroom Web (útil para Linux ou servidores sem interface gráfica). Para testar com capturas sintéticas, rode `DEMO_MODE=1 ./run.sh`. Para publicar exclusivamente na sua malha, use `deploy/tailscale-serve.sh` (porta Tailnet `8600` → `127.0.0.1:4600`) e informe `OBTURA_PUBLIC_URLS` com a origem HTTPS para o QR de pareamento.

## Desenvolvimento e Testes

### 1. Servidor Companion Rust + Darkroom Web PWA (`http://127.0.0.1:4600`)
```bash
cd apps/obtura/server
RUSTFLAGS="-D warnings" cargo test
DEMO_MODE=1 OBTURA_BIND=127.0.0.1:4600 cargo run
```

### 2. Aplicativo React Native + Expo (Web & Android)
```bash
cd apps/obtura/app
npm install --legacy-peer-deps
npm run typecheck
npm test
EXPO_PUBLIC_DEMO_MODE=1 npx expo start --web --port 8089
# Build nativo Android (Galaxy S24):
npx expo prebuild --platform android
npx expo run:android
```

### 3. App nativo macOS (SwiftUI + Companion Rust)

```bash
cd macos
./build.sh --ci        # compila, roda o selftest (79 checagens) e valida o bundle
./build.sh --install   # gera ZIP/DMG em macos/dist e instala em /Applications/SelfStream Hub/Obtura.app
```

O `build.sh` compila o Companion Rust em release quando necessário, compila o app Swift, gera o ícone a partir de `app/assets/brand/icon.png`, embute `obtura-server`, `web/` e as licenças, assina ad-hoc, roda `--selftest` e empacota `.zip` e `.dmg`.

### 4. Publicação Privada na Tailnet
```bash
./deploy/tailscale-serve.sh --print-url
./deploy/tailscale-serve.sh
```

## Licença
[GNU AGPL-3.0-or-later](LICENSE) · Copyright (c) 2026 Diego Barreto (`BarretoDiego`).
