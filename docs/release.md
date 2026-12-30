# Build e atualização do Obtura

O repositório público do Obtura gera APK Android ARM64 e Companion Linux pela aba Actions. A configuração da Esteira usa os mesmos testes e o mesmo script do APK. O APK de QA tem o bundle embutido e usa a assinatura de desenvolvimento do Gradle. Instalações que precisam permanecer atualizáveis usam a mesma chave Android em todos os APKs distribuídos.

## Releases públicas no GitHub

Além dos artefatos de CI, cada release publica `obtura-android-arm64.apk`, `obtura-linux-amd64.tar.gz`, `obtura-macos-arm64.tar.gz`, `obtura-macos-arm64.dmg` (app nativo macOS) e `SHA256SUMS`. Os pacotes do Companion headless contêm `obtura-server`, `web/`, `run.sh`, `LEIA-ME.md`, `LICENSE` e `THIRD-PARTY-NOTICES.md`. O `run.sh` aponta `OBTURA_WEB_DIR` para o `web/` do pacote e inicia o servidor em `127.0.0.1:4600`.

O `Obtura.app` nativo é gerado por `cd macos && ./build.sh`: compila SwiftUI + AppKit, embute `obtura-server`, `web/`, ícone e licenças, executa `--selftest` (79 checagens de modelos, API, formatação e QR) e empacota `Obtura-<versão>.zip`, `Obtura-<versão>.dmg` e `obtura-macos-arm64.dmg`. O app conversa com `127.0.0.1:4600` (serviço existente ou servidor embutido iniciado sob demanda com dados em `~/Library/Application Support/Obtura/data`). No build de CI, use `./build.sh --ci` para compilar e rodar o selftest sem empacotar DMG.

O APK público é assinado com a chave de desenvolvimento do Gradle; quem for distribuir por loja ou canal próprio deve assinar com a própria chave.

## OTA na malha

O Companion atende o protocolo Expo Updates em `/ota/manifest`. Use uma origem HTTPS acessível pela sua malha. Em Tailscale, `deploy/tailscale-serve.sh --print-url` fornece a origem no nó do Companion. Em Headscale, use a origem HTTPS do Caddy. Configure também `OBTURA_PUBLIC_URLS` para o QR anunciar o mesmo Companion.

A chave privada do OTA fica no computador de publicação. O certificado público entra no APK por `OBTURA_OTA_CERT`. Com a origem e o certificado configurados, rode `bash scripts/build-android.sh` dentro de `app/`. O comando aceita `OBTURA_OTA_ORIGIN` e `OBTURA_OTA_CERT`. Um APK instalado sem essas variáveis precisa ser substituído por um APK com OTA habilitado.

Para gerar uma atualização a partir do mesmo checkout e das mesmas dependências:

```sh
npx expo export --platform android --output-dir dist/ota-export
node scripts/package-ota.cjs dist/ota-export dist/ota-publication
```

O empacotamento também recebe `OBTURA_OTA_KEY`, caminho da chave privada que corresponde ao certificado. Transfira a pasta da revisão para `OBTURA_DATA_DIR/ota/` no Companion. Copie os arquivos de `assets/` primeiro. Publique `manifest.json` por renomeação no mesmo filesystem depois que todos os assets estiverem presentes. O cliente verifica a assinatura e a compatibilidade antes do próximo lançamento. Com o comportamento padrão, um lançamento baixa a atualização e o seguinte a aplica.

Mudanças nas dependências ou nas bridges nativas geram outra versão de runtime e exigem um APK. Uma alteração só no JavaScript ou nas imagens de aula pode seguir por OTA. Conserve o manifesto anterior e os assets enquanto houver aparelhos usando aquela versão.
