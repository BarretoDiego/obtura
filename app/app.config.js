const { relative, resolve } = require('node:path');
const { runtimeVersion, updatesOrigin } = require('./scripts/ota-config.cjs');

module.exports = ({ config }) => {
  const origin = updatesOrigin();
  const base = { ...config, runtimeVersion: runtimeVersion() };
  if (!origin) return { ...base, updates: { enabled: false } };

  const certificate = process.env.OBTURA_OTA_CERT;
  if (!certificate) throw new Error('Configure OBTURA_OTA_CERT para compilar com OTA.');

  return {
    ...base,
    updates: {
      enabled: true,
      url: `${origin}/ota/manifest`,
      codeSigningCertificate: relative(__dirname, resolve(certificate)),
      codeSigningMetadata: { keyid: 'obtura', alg: 'rsa-v1_5-sha256' },
    },
  };
};
