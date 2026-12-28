const { runtimeVersion, updatesOrigin } = require('./scripts/ota-config.cjs');

module.exports = ({ config }) => {
  const origin = updatesOrigin();
  if (!origin) return { ...config, updates: { enabled: false } };

  const certificate = process.env.OBTURA_OTA_CERT;
  if (!certificate) throw new Error('Configure OBTURA_OTA_CERT para compilar com OTA.');

  return {
    ...config,
    runtimeVersion: runtimeVersion(),
    updates: {
      enabled: true,
      url: `${origin}/ota/manifest`,
      codeSigningCertificate: certificate,
      codeSigningMetadata: { keyid: 'obtura', alg: 'rsa-v1_5-sha256' },
    },
  };
};
