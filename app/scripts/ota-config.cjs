const { createHash } = require('node:crypto');
const { readFileSync, readdirSync } = require('node:fs');
const { join } = require('node:path');

const root = join(__dirname, '..');

function runtimeVersion() {
  const hash = createHash('sha256');
  function include(path) {
    for (const entry of readdirSync(join(root, path), { withFileTypes: true }).sort(
      (left, right) => left.name.localeCompare(right.name, 'en'),
    )) {
      if (['build', '.gradle', '.cxx', 'node_modules'].includes(entry.name)) continue;
      const relative = `${path}/${entry.name}`;
      if (entry.isDirectory()) include(relative);
      else if (entry.isFile()) add(relative);
    }
  }
  function add(path) {
    const bytes = readFileSync(join(root, path));
    hash.update(`${path}:${bytes.length}:`);
    hash.update(bytes);
  }
  for (const file of ['app.config.js', 'app.json', 'package-lock.json', 'scripts/ota-config.cjs', 'assets/brand/icon.png']) {
    add(file);
  }
  include('plugins');
  for (const module of readdirSync(join(root, 'modules')).sort()) {
    const path = `modules/${module}`;
    add(`${path}/expo-module.config.json`);
    include(`${path}/android`);
  }
  return hash.digest('hex');
}

function updatesOrigin() {
  const value = process.env.OBTURA_OTA_ORIGIN;
  if (!value) return null;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.origin !== value.replace(/\/$/, '')) {
    throw new Error('OBTURA_OTA_ORIGIN deve ser uma origem HTTPS, sem caminho ou credenciais.');
  }
  return url.origin;
}

module.exports = { runtimeVersion, updatesOrigin };
