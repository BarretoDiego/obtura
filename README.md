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
│       ├── raw/                 # Pipeline RAW não-destrutivo + 11 receitas clássicas + slots C1–C3/U1–U3
│       ├── learning/            # 120 micro-aulas, 24 missões relâmpago, Coach ao Vivo, Crítica e Atlas 530 locais
│       ├── sync/                # Pareamento v2 (HMAC-SHA256 vetor 625877), cliente Companion e sidecar .XMP
│       ├── components/          # Visor Ótico, Roda Mecânica Tátil, Histograma SVG, Widgets 3D
│       └── screens/             # Visor Pro · Lab RAW · Academia & Atlas · Rolo & Metadados · Sistema & Sync
├── server/                      # Companion Server + Motor RAW nativo em Rust (axum + selfstream-kit)
├── web/                         # Darkroom Desktop Companion Web PWA (Mesa de Luz SSE + Motor RAW Rust)
├── deploy/                      # tailscale-serve.sh (:8600 -> 127.0.0.1:4600) e Caddyfile Headscale
└── docs/ui-study.md             # Estudo de interfaces e ergonomia (Leica / Halide / Ricoh GR)
```

## Principais Recursos

1. **Controle Hardware Galaxy S24 (Bridge Nativa Camera2)**
   - Acesso direto às lentes físicas (`0.6x 13mm UW`, `1x 24mm 50MP`, `3x 69mm Tele`, `Front 26mm`), `CONTROL_AE_MODE_OFF` (ISO + obturador manuais), `CONTROL_AF_MODE_OFF` (foco em dioptrias + **Snap Focus hiperfocal**), balanço de branco em Kelvin/RGB, **RAW DNG 12/16-bit** via `DngCreator`, **AEB Bracketing**, **Câmeras Paralelas (Dual-Cam)** (`concurrentCameraIds` + multi-câmera lógica) e telemetria off-UI de histograma RGB/Luma, Zebra e Focus Peaking.
2. **Integração Completa com Android OS**
   - **Câmera padrão do sistema** (`STILL_IMAGE_CAMERA`, `STILL_IMAGE_CAMERA_SECURE`, `IMAGE_CAPTURE` com `EXTRA_OUTPUT`, abertura na tela de bloqueio / duplo toque no botão lateral).
   - **3 Widgets de tela inicial** (Disparo Rápido 4×2, Missão & Luz SP NOAA 4×2, Obturador Compacto 2×1), **Quick Settings Tile** (*Obtura Snap*), **App Shortcuts**, disparo pelo **Botão de Volume / S Pen**, háptica mecânica, `MediaStore` + EXIF completo e sincronização em segundo plano via `WorkManager`.
3. **Motor RAW & Receitas de Câmeras/Filmes Clássicos (App + Rust)**
   - 11 receitas fiéis (**Ricoh GR Positive Film**, **Ricoh GR Hi-Contrast B&W**, **Leica M11 Monochrom**, **CineStill 800T com Halation & Pro-Mist Bloom**, **Fuji Classic Chrome**, **Fuji Classic Neg.**, **Kodak Portra 400**, **Kodak Tri-X 400**, **Fuji Velvia 50**, **Hasselblad HNCS**, **Sensor DNG Neutro**) + criação e sincronização de receitas customizadas em slots `C1–C3` / `U1–U3`.
4. **Academia do Zero ao Profissional & Atlas de 530 Localidades**
   - **120 micro-aulas** em 10 patentes progressivas, **24 missões relâmpago (5–15 min)**, **18 aulas aprofundadas com quiz**, **Laboratório Ótico Hiperfocal**, **Coach ao Vivo** no visor e **530 localidades reais** (200 SP Capital, 100 Litoral SP, 100 Interior SP & Serras, 10 Entorno SP, 120 Brasil) com estilos, composição, preset de 1 toque e check-in de portfólio.
5. **Metadados Completos + Companion Rust + Ponte Revela / Google Fotos**
   - Metadados enriquecidos (EXIF, ótica/DOF/EV100, GPS/bússola/inclinação/fase solar, harmonia de cor, IPTC) e exportação de sidecar **`.xmp`** (`GET /v1/captures/{id}/xmp`).
   - Exclusivo na malha Tailscale/Headscale (`127.0.0.1:4600` → Tailnet `:8600`), Pareamento v2 (`HMAC-SHA256`, tokens SHA-256 individuais), deduplicação SHA-256, SSE em tempo real e ponte opcional para **Revela Photos Inbox / Google Fotos**.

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

### 3. Publicação Privada na Tailnet
```bash
./deploy/tailscale-serve.sh --print-url
./deploy/tailscale-serve.sh
```

## Licença
[GNU AGPL-3.0-or-later](LICENSE) · Copyright (c) 2026 Diego Barreto (`BarretoDiego`).
