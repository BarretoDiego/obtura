# Estudo de Interfaces e Experiência do Usuário — Obtura

> **Obtura** (`org.selfstream.obtura`) — Câmera profissional Android (foco inicial no Samsung Galaxy S24, expansível para outros aparelhos), escola prática de fotografia (do iniciante ao profissional, com ênfase em fotografia de rua em São Paulo de bike/a pé e viagens/trilhas/praias) e sincronia privada via Tailscale/Headscale com o Homelab e ponte para Revela Photos / Google Fotos.

---

## 1. Análise Comparativa de Referências Profissionais

Para projetar uma interface que una **controle mecânico imediato** (fotografia de rua em movimento) e **profundidade técnica** (controle granular Camera2 + aprendizado guiado), estudamos cinco referências de indústria:

| Referência | O que funciona excepcionalmente bem | O que evitar / melhorar no Obtura |
|---|---|---|
| **Leica Q3 / M11 & Leica Fotos** | Hierarquia tipográfica limpa, leitura instantânea de abertura/obturador/ISO em fonte tabular, sensação tátil de anel mecânico, preto absoluto que não compete com a cena. | Menus profundos lentos em momentos decisivos; no Obtura, tudo que importa no clique fica na zona do polegar. |
| **Halide Mark II** | Gestos precisos de foco/exposição, Focus Peaking e Histograma limpos, distinção clara entre modo rápido e modo manual completo. | Foco exclusivo em iOS; no Obtura, aproveitamos toda a liberdade da Android Camera2 API (múltiplas lentes físicas, RAW DNG 12/16-bit, câmeras paralelas/concorrentes). |
| **Ricoh GR III (Padrão ouro de Street Photography)** | **Snap Focus (Foco Hiperfocal instantâneo)** para clicar na rua sem esperar autofoco; operação com uma única mão (essencial ao parar a bike em São Paulo). | Sem feedback visual didático; no Obtura, o modo **Rua / Snap** mostra a faixa de nitidez em metros (ex.: `1.8m → ∞`) e ensina o porquê. |
| **Samsung Expert RAW / Camera Pro** | Acesso às lentes físicas do S24 (`13mm UW`, `24mm Wide 50MP`, `69mm Tele 3x`), controle manual de Kelvin e RAW DNG. | Interface carregada de ícones pequenos no topo, sem modo multi-câmera manual real, sem escola de fotografia e sem sync privado para Homelab. |
| **Sony Photography Pro** | Telemetria de nível profissional (nível eletrônico, histograma, modo AEB/bracketing, separação clara de modos de disparo). | Densidade excessiva para quem está aprendendo; no Obtura, controles avançados se adaptam ao nível do fotógrafo (Guiado vs. Pro Completo). |

---

## 2. Ergonomia para o Uso Real (Rua de Bike em SP + Trilhas & Viagens)

### 2.1 Regra da Zona do Polegar (One-Handed Street Ergonomics)
Quando você está pedalando pela Paulista, Minhocão, Centro ou Vila Madalena e vê um raio de luz dramático entre prédios:
1. **Tempo de saque < 1 segundo**: o app abre direto no **Visor**, nunca numa home promocional.
2. **Todos os controles de disparo na metade inferior** (alcance natural do polegar direito/esquerdo):
   - Seletor de lentes físicas do S24 (`0.6x · 13mm`, `1x · 24mm`, `3x · 69mm`, `DUAL`).
   - Anel tátil rotativo (Roda Mecânica) para ajustar `ISO`, `Obturador (S)`, `Foco (MF)`, `Kelvin (WB)` ou `EV` com feedback háptico por detent.
   - Botão de obturador de alto contraste + atalho **Snap Street** (trava foco hiperfocal + obturador rápido `1/500s` ou modo noturno `1/60s`).
3. **Telemetria passiva no topo (somente leitura / toques rápidos)**:
   - Histograma RGB/Luma compacto (deslocável/colapsável).
   - Indicadores de formato (`DNG+JPG`, `50MP`, `AEB ±2EV`, `DUAL`), estado do pareamento Tailscale (`Homelab · Sync OK`) e toggle silencioso do **Coach ao Vivo**.

### 2.2 Uso Noturno em São Paulo & Sol Forte na Praia/Trilha
- **Superfície Obsidiana (`#090A0C`)** e overlays translúcidos escuros (`rgba(9, 10, 12, 0.72)`): preserva a adaptação noturna dos olhos à noite no Centro/Liberdade e evita reflexos de UI no visor.
- **Sinalização de Instrumentação em Âmbar Fotográfico (`#F5A623`)** e **Carmim Leica (`#E5484D`)**: altíssima legibilidade mesmo sob sol forte na praia ou trilha, com contraste WCAG AAA nos números de exposição.
- **Tipografia Tabular (`tabular-nums`)**: velocidades (`1/1000s`, `1/30s`, `2.0s`), ISO (`100`, `800`, `3200`) e Kelvin (`3200K`, `5600K`) nunca "pulam" horizontalmente ao girar o anel.

---

## 3. Sistema Visual & Tokens de Design

| Token | Valor | Uso |
|---|---|---|
| `bg.obsidian` | `#090A0C` | Fundo do visor e darkroom (preto ótico OLED) |
| `bg.chassis` | `#121418` | Superfícies de painéis, cartões da academia e drawers |
| `bg.elevated` | `#1B1F26` | Botões táteis, seletores de lente e chips ativos |
| `border.hairline` | `rgba(255,255,255,0.10)` | Divisórias sutis de instrumento óptico |
| `accent.amber` | `#F5A623` | Parâmetro manual ativo, marcação de foco hiperfocal, destaque de missão |
| `accent.crimson` | `#E5484D` | Botão de gravação/obturador armado, alerta de clipping/zebra, marcação Leica |
| `accent.cyan` | `#38BDF8` | Telemetria de rede Tailscale, sincronização Homelab, Focus Peaking alternativo |
| `accent.emerald` | `#22C55E` | Exposição equilibrada, horizonte nivelado, backup confirmado no Homelab |
| `text.primary` | `#F4F5F7` | Leituras principais e títulos |
| `text.secondary` | `#9CA3AF` | Metadados EXIF secundários e explicações didáticas |

---

## 4. Arquitetura de Informação (4 Espaços Coesos)

```text
┌──────────────────────────────────────────────────────────┐
│  [1] VISOR PRO        [2] ACADEMIA        [3] ROLO       │  [4] REDE/SYNC
│  • Lentes S24         • Trilha Ini→Pro    • Grade RAW    │  • Pareamento v2 QR
│  • Câmeras Paralelas  • Missões Rua SP    • EXIF + Hist  │  • Status Homelab
│  • Roda ISO/S/MF/WB   • Missões Trilhas   • Crítica IA   │  • Ponte Revela/GPhotos
│  • Peaking/Zebra/Hist • Labs Interativos  • Paleta Cor   │  • Inspetor Hardware S24
│  • Guias Composição   • "Carregar Preset" • Fila Sync    │
│  • Coach ao Vivo      • Simulador Ótico                  │
└──────────────────────────────────────────────────────────┘
```

### Princípio de Revelação Progressiva (Iniciante → Profissional)
- **Nível Guiado (Iniciante/Explorador)**: exibe dicas sutis no **Coach ao Vivo** (ex.: *"1/15s na mão pode borrar — suba o ISO para 800 ou apoie no guidão"*), explicações rápidas ao tocar em qualquer controle (`ISO`, `S`, `MF`, `WB`) e guias de composição com anotações.
- **Nível Profissional (Manual Puro)**: recolhe o coach para um ícone discreto, prioriza Histograma RGB, Zebra 95%, Focus Peaking, RAW DNG 12/16-bit, AEB Bracketing e Câmeras Paralelas sem fricção.

---

## 5. Companion Desktop / Homelab (Darkroom Web PWA)

No computador (via `http://127.0.0.1:4600` ou `https://<homelab>:8600` na Tailnet):
- **Layout 3 colunas tipo mesa de luz (Lightroom/Capture One minimalista)**:
  1. **Barra lateral esquerda**: filtros por Lente S24 (`13mm`, `24mm`, `69mm`, `Dual`), Formato (`RAW DNG`, `JPEG`), Estilo/Missão (`Rua SP`, `Noturna`, `Trilhas`, `Praia`), status de sincronização e ponte Google Fotos / Revela Photos.
  2. **Mesa de luz central**: grade responsiva atualizada em tempo real via **SSE** assim que a foto é tirada no S24.
  3. **Inspetor direito**: foto em alta resolução, alternador de câmera primária/secundária (quando captura paralela), Histograma RGB, EXIF completo, paleta de cores dominante, notas da missão de aprendizado e botões de download do original `.dng` ou envio para Revela Photos / Google Fotos.
