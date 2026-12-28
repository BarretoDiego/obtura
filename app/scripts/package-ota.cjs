const { createHash, createPrivateKey, randomUUID, sign, verify, X509Certificate } = require('node:crypto');
const { mkdir, readFile, rename, writeFile } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { runtimeVersion, updatesOrigin } = require('./ota-config.cjs');

async function main() {
  const [exportDir, outputDir] = process.argv.slice(2);
  const origin = updatesOrigin();
  const certificatePath = process.env.OBTURA_OTA_CERT;
  const keyPath = process.env.OBTURA_OTA_KEY;
  if (!exportDir || !outputDir || !origin || !certificatePath || !keyPath) {
    throw new Error('Use package-ota.cjs <expo-export> <destino> com OBTURA_OTA_ORIGIN, OBTURA_OTA_CERT e OBTURA_OTA_KEY.');
  }

  const version = runtimeVersion();
  const exportRoot = resolve(exportDir);
  const metadata = JSON.parse(await readFile(join(exportRoot, 'metadata.json'), 'utf8'));
  const android = metadata.fileMetadata?.android;
  if (!android?.bundle || !Array.isArray(android.assets)) throw new Error('Exportação Android inválida.');

  const target = join(resolve(outputDir), version);
  const assetsDir = join(target, 'assets');
  await mkdir(assetsDir, { recursive: true });

  async function packageAsset(path, extension, key, contentType) {
    const source = resolve(exportRoot, path);
    if (!source.startsWith(exportRoot + '/') || !/^[a-z\d]{1,8}$/i.test(extension)) {
      throw new Error(`Caminho de asset inválido: ${path}`);
    }
    const data = await readFile(source);
    const hash = createHash('sha256').update(data).digest('base64url');
    const file = `${hash}.${extension}`;
    try {
      await writeFile(join(assetsDir, file), data, { flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST' || !data.equals(await readFile(join(assetsDir, file)))) throw error;
    }
    return {
      hash, key, contentType, fileExtension: `.${extension}`,
      url: `${origin}/ota/${version}/assets/${file}`,
    };
  }

  const mimeTypes = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
    svg: 'image/svg+xml', gif: 'image/gif', ttf: 'font/ttf', otf: 'font/otf',
  };
  const manifest = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    runtimeVersion: version,
    launchAsset: await packageAsset(android.bundle, 'hbc', 'bundle', 'application/javascript'),
    assets: await Promise.all(android.assets.map(({ path, ext }) => {
      if (!mimeTypes[ext]) throw new Error(`Tipo de asset OTA sem mapeamento: ${ext}`);
      return packageAsset(path, ext, path.split('/').at(-1), mimeTypes[ext]);
    })),
    metadata: {},
    extra: {},
  };
  const body = JSON.stringify(manifest);
  const key = createPrivateKey(await readFile(keyPath));
  const cert = new X509Certificate(await readFile(certificatePath));
  const signature = sign('sha256', Buffer.from(body), key);
  if (!verify('sha256', Buffer.from(body), cert.publicKey, signature)) {
    throw new Error('Certificado e chave de assinatura OTA não correspondem.');
  }

  const staged = join(target, `.${manifest.id}.json`);
  await writeFile(staged, JSON.stringify({ body, signature: signature.toString('base64') }));
  await rename(staged, join(target, 'manifest.json'));
  process.stdout.write(`${target}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
