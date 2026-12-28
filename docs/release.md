# Build e atualização do Obtura

O repositório privado do Obtura gera APK Android ARM64 e Companion Linux pela aba Actions. A configuração da Esteira usa os mesmos testes e o mesmo script do APK. O APK de QA tem o bundle embutido e usa a assinatura de desenvolvimento do Gradle. Instalações que precisam permanecer atualizáveis usam a mesma chave Android em todos os APKs distribuídos.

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
