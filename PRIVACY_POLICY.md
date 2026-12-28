# Política de Privacidade — Obtura

O **Obtura** é um aplicativo open source (`AGPL-3.0-or-later`) do **SelfStream Hub**, projetado para operar sob controle exclusivo do usuário em seu próprio dispositivo e Homelab.

1. **Sem telemetria nem rastreamento**: o Obtura não envia fotos, metadados EXIF, localização GPS, progresso de aprendizado nem analytics para servidores de terceiros.
2. **Armazenamento local e na sua rede privada**: capturas (JPEG, HEIF, RAW DNG), presets e progresso de lições permanecem no aparelho e, quando pareado pelo usuário, são sincronizados diretamente com o servidor Companion do próprio usuário via Tailscale ou Headscale.
3. **Permissões do dispositivo**:
   - **Câmera**: necessária para captura manual, controles Camera2, RAW/DNG, câmeras paralelas e leitura do QR de pareamento.
   - **Armazenamento / Galeria**: necessária para salvar fotos e sincronizar capturas.
   - **Sensores (acelerômetro/giroscópio)**: usados localmente para o nível eletrônico de horizonte.
   - **Localização (opcional)**: usada apenas se o usuário habilitar geotagging EXIF nas capturas.
4. **Integração opcional com Google Fotos**: desativada por padrão; quando configurada pelo próprio usuário no servidor do Homelab (via Revela Photos ou OAuth/rclone pessoal), o envio ocorre diretamente do Homelab para a conta Google autorizada pelo usuário.
