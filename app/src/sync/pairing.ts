/**
 * Obtura — SelfStream Hub Pairing v2 Protocol, Pure-JS HMAC-SHA256,
 * Tailscale/Headscale TLS Route Policy, and Adobe XMP Sidecar Generator.
 *
 * Works identically on Android (Hermes), Web (Expo Web), and Node.js unit tests
 * without any native crypto dependency or hardcoded personal tailnet URLs.
 */

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

export function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      out.push(code);
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      const cp = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f),
      );
    } else {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(out);
}

export function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim().toLowerCase();
  if (clean.length % 2 !== 0 || !/^[0-9a-f]*$/.test(clean)) {
    throw new Error('Invalid hexadecimal input');
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function sha256Bytes(message: Uint8Array): Uint8Array {
  const bitLen = message.length * 8;
  const paddedLen = Math.ceil((message.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(message);
  padded[message.length] = 0x80;

  const view = new DataView(padded.buffer);
  const hiBits = Math.floor(bitLen / 0x100000000);
  const loBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, hiBits, false);
  view.setUint32(paddedLen - 4, loBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  outView.setUint32(20, h5, false);
  outView.setUint32(24, h6, false);
  outView.setUint32(28, h7, false);
  return out;
}

export function sha256HexString(input: string): string {
  return bytesToHex(sha256Bytes(utf8ToBytes(input)));
}

export function hmacSha256(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  const keyBlock = new Uint8Array(blockSize);
  if (key.length > blockSize) {
    keyBlock.set(sha256Bytes(key));
  } else {
    keyBlock.set(key);
  }

  const oKeyPad = new Uint8Array(blockSize);
  const iKeyPad = new Uint8Array(blockSize);
  for (let i = 0; i < blockSize; i++) {
    oKeyPad[i] = keyBlock[i] ^ 0x5c;
    iKeyPad[i] = keyBlock[i] ^ 0x36;
  }

  const inner = new Uint8Array(blockSize + message.length);
  inner.set(iKeyPad);
  inner.set(message, blockSize);
  const innerHash = sha256Bytes(inner);

  const outer = new Uint8Array(blockSize + 32);
  outer.set(oKeyPad);
  outer.set(innerHash, blockSize);
  return sha256Bytes(outer);
}

/**
 * SelfStream Hub Pairing v2 6-digit verification code.
 * Mandatory vector:
 *   secret = "00112233445566778899aabbccddeeff"
 *   nonce  = "0123456789abcdef"
 *   code   = "625877"
 */
export function computePairingCodeV2(secretHex: string, nonce: string): string {
  const key = hexToBytes(secretHex);
  const msg = utf8ToBytes(nonce);
  const mac = hmacSha256(key, msg);
  const view = new DataView(mac.buffer, mac.byteOffset, mac.byteLength);
  const num = view.getUint32(0, false);
  return String(num % 1_000_000).padStart(6, '0');
}

export function formatPairingCode(code: string): string {
  const digits = code.replace(/\D/g, '').padStart(6, '0').slice(0, 6);
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

export function generateRandomNonceHex(byteLength = 8): string {
  const bytes = new Uint8Array(byteLength);
  const cryptoObj = (globalThis as { crypto?: { getRandomValues?: (arr: Uint8Array) => void } })
    .crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return bytesToHex(bytes);
}

// ---------------------------------------------------------------------------
// TLS Route Policy (SelfStream Hub Mesh: Tailscale Easy & Headscale + Caddy)
// ---------------------------------------------------------------------------

export type TlsRoutePolicy =
  | 'system-tls'
  | 'pinned-lan-fingerprint'
  | 'insecure-http-local'
  | 'rejected-cleartext';

export interface RouteClassification {
  url: string;
  hostname: string;
  protocol: string;
  policy: TlsRoutePolicy;
  routeKind: 'mesh-dns' | 'public-dns' | 'lan-ip' | 'cgnat-ip' | 'mdns-local' | 'loopback';
  requiresFingerprint: boolean;
  allowedOverJsFetch: boolean;
  labelPtBr: string;
}

function isIpv4(host: string): boolean {
  const parts = host.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) >= 0 && Number(p) <= 255);
}

function classifyIpv4(host: string): RouteClassification['routeKind'] | null {
  if (!isIpv4(host)) return null;
  const [a, b] = host.split('.').map(Number);
  if (a === 127) return 'loopback';
  if (a === 100 && b >= 64 && b <= 127) return 'cgnat-ip';
  if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)) {
    return 'lan-ip';
  }
  return 'lan-ip';
}

function isLoopbackHost(host: string): boolean {
  return host === 'localhost' || host === '::1' || host.startsWith('127.');
}

/**
 * Classifies a candidate server URL according to SelfStream Hub TLS rules:
 * - Cleartext `http://` on ANY non-loopback host is REJECTED (`rejected-cleartext`).
 * - Any valid HTTPS domain (`*.ts.net`, Headscale custom domain, public domain) uses `system-tls` (NO `fp` required).
 * - Private IPs, CGNAT `100.64.0.0/10` raw IPs, `*.local`, IPv6 ULA/link-local require `pinned-lan-fingerprint`
 *   (and cannot be silently used over JS `fetch` where native certificate leaf pinning is unavailable).
 */
export function classifyTlsRoutePolicy(rawUrl: string): RouteClassification {
  const parsed = new URL(rawUrl);
  const protocol = parsed.protocol.toLowerCase();
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const isHttps = protocol === 'https:';
  const isHttp = protocol === 'http:';

  if (!isHttps && !isHttp) {
    throw new Error(`Protocolo de rede não suportado: ${protocol}`);
  }

  if (isLoopbackHost(host)) {
    return {
      url: rawUrl,
      hostname: host,
      protocol,
      policy: isHttps ? 'pinned-lan-fingerprint' : 'insecure-http-local',
      routeKind: 'loopback',
      requiresFingerprint: isHttps,
      allowedOverJsFetch: isHttp,
      labelPtBr: isHttp
        ? 'Localhost HTTP (Desenvolvimento / Demo)'
        : 'Localhost HTTPS (Pinagem TLS)',
    };
  }

  if (isHttp) {
    return {
      url: rawUrl,
      hostname: host,
      protocol,
      policy: 'rejected-cleartext',
      routeKind: classifyIpv4(host) ?? (host.endsWith('.local') ? 'mdns-local' : 'public-dns'),
      requiresFingerprint: false,
      allowedOverJsFetch: false,
      labelPtBr: 'HTTP sem criptografia bloqueado fora de localhost',
    };
  }

  const ipv4Kind = classifyIpv4(host);
  if (ipv4Kind) {
    return {
      url: rawUrl,
      hostname: host,
      protocol,
      policy: 'pinned-lan-fingerprint',
      routeKind: ipv4Kind,
      requiresFingerprint: true,
      allowedOverJsFetch: false,
      labelPtBr:
        ipv4Kind === 'cgnat-ip'
          ? 'IP Tailscale/CGNAT (Exige Pinagem TLS nativa)'
          : 'Rede Local LAN (Exige Pinagem TLS nativa)',
    };
  }

  if (host.includes(':') || host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
    return {
      url: rawUrl,
      hostname: host,
      protocol,
      policy: 'pinned-lan-fingerprint',
      routeKind: 'lan-ip',
      requiresFingerprint: true,
      allowedOverJsFetch: false,
      labelPtBr: 'IPv6 Local/ULA (Exige Pinagem TLS nativa)',
    };
  }

  if (host.endsWith('.local')) {
    return {
      url: rawUrl,
      hostname: host,
      protocol,
      policy: 'pinned-lan-fingerprint',
      routeKind: 'mdns-local',
      requiresFingerprint: true,
      allowedOverJsFetch: false,
      labelPtBr: 'mDNS .local (Exige Pinagem TLS nativa)',
    };
  }

  if (host.endsWith('.ts.net')) {
    return {
      url: rawUrl,
      hostname: host,
      protocol,
      policy: 'system-tls',
      routeKind: 'mesh-dns',
      requiresFingerprint: false,
      allowedOverJsFetch: true,
      labelPtBr: 'Tailscale HTTPS (TLS do Sistema)',
    };
  }

  return {
    url: rawUrl,
    hostname: host,
    protocol,
    policy: 'system-tls',
    routeKind: 'public-dns',
    requiresFingerprint: false,
    allowedOverJsFetch: true,
    labelPtBr: 'Domínio HTTPS / Headscale + Caddy (TLS do Sistema)',
  };
}

/**
 * Enforces strict transport security before any JS `fetch` request:
 * - Blocks cleartext `http://` on non-loopback hosts.
 * - Blocks `pinned-lan-fingerprint` routes over JS `fetch` (where leaf cert pinning is unavailable)
 *   instead of silently connecting without pinning, instructing to use the HTTPS Tailscale/Headscale domain.
 */
export function assertFetchRouteTlsSafe(rawUrl: string): RouteClassification {
  const route = classifyTlsRoutePolicy(rawUrl);
  if (route.policy === 'rejected-cleartext') {
    throw new Error(
      `Conexão HTTP sem TLS bloqueada para "${route.hostname}". Use HTTPS via domínio Tailscale (*.ts.net) ou Headscale + Caddy.`,
    );
  }
  if (route.policy === 'pinned-lan-fingerprint') {
    throw new Error(
      `A rota "${route.hostname}" exige pinagem de certificado TLS (${route.labelPtBr}), indisponível no fetch JS. Use o domínio HTTPS do Tailscale (*.ts.net) ou Headscale + Caddy.`,
    );
  }
  return route;
}

// ---------------------------------------------------------------------------
// Pairing v2 QR URI Parser & Claim/Poll/Ack Client
// ---------------------------------------------------------------------------

export interface ParsedPairingUri {
  scheme: string;
  version: number;
  name: string;
  secret: string;
  urls: string[];
  routes: RouteClassification[];
  fingerprint: string | null;
}

export function parsePairingUri(rawUri: string): ParsedPairingUri {
  const trimmed = rawUri.trim();
  const parsed = new URL(trimmed);
  const scheme = parsed.protocol.replace(/:$/, '').toLowerCase();

  if (scheme !== 'obtura' && scheme !== 'suite' && scheme !== 'lobby') {
    throw new Error(`Esquema de pareamento não suportado: ${scheme}`);
  }

  const params = parsed.searchParams;
  const version = Number(params.get('v') ?? '0');
  if (version !== 2) {
    throw new Error(`Versão de pareamento inválida (esperado v=2, recebido v=${version || 'ausente'})`);
  }

  const secret = (params.get('pair') ?? '').trim().toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(secret)) {
    throw new Error('Segredo de pareamento inválido (esperado 32 caracteres hex)');
  }

  const urls = params
    .getAll('url')
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//i.test(u));

  if (urls.length === 0) {
    throw new Error('QR de pareamento não contém nenhuma URL válida');
  }

  const fpRaw = (params.get('fp') ?? '').trim().toLowerCase().replace(/:/g, '');
  const fingerprint = fpRaw ? fpRaw : null;
  if (fingerprint && !/^[0-9a-f]{64}$/.test(fingerprint)) {
    throw new Error('Fingerprint TLS (fp) inválido (esperado SHA-256 de 64 hex)');
  }

  const routes = urls.map((u) => classifyTlsRoutePolicy(u));
  const cleartextRoute = routes.find((r) => r.policy === 'rejected-cleartext');
  if (cleartextRoute) {
    throw new Error(
      `QR contém URL HTTP insegura fora de localhost (${cleartextRoute.hostname}). Exija HTTPS Tailscale/Headscale.`,
    );
  }

  const hasUnpinnedLocalOnly =
    routes.every((r) => r.requiresFingerprint) && !fingerprint;
  if (hasUnpinnedLocalOnly) {
    throw new Error('Rotas LAN/IP exigem fingerprint SHA-256 (fp) no QR Code');
  }

  const name = (params.get('name') ?? 'SelfStream Obtura').trim();

  return {
    scheme,
    version,
    name,
    secret,
    urls,
    routes,
    fingerprint,
  };
}

/**
 * Picks the highest-priority route that is safe for JS `fetch` (`system-tls` first, then localhost dev),
 * or throws a clear PT-BR error if only `pinned-lan-fingerprint` routes exist.
 */
export function selectBestFetchPairingRoute(parsed: ParsedPairingUri): RouteClassification {
  const safe = parsed.routes.find((r) => r.allowedOverJsFetch);
  if (safe) return safe;
  // Trigger explicit PT-BR TLS pinning / cleartext guidance error
  return assertFetchRouteTlsSafe(parsed.urls[0]);
}

export interface PairingClaimResponse {
  requestId: string;
  code: string;
  expiresInSec: number;
  serverUrl: string;
}

export interface PairingPollResponse {
  status: 'pending' | 'approved' | 'denied' | 'expired';
  token?: string;
  deviceId?: string;
  role?: 'owner' | 'friend';
}

export async function claimPairingV2(
  baseUrl: string,
  secret: string,
  deviceName: string,
  platform: 'android' | 'web' | 'ios' = 'android',
): Promise<PairingClaimResponse> {
  assertFetchRouteTlsSafe(baseUrl);
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const nonce = generateRandomNonceHex(8);
  const expectedCode = computePairingCodeV2(secret, nonce);

  const resp = await fetch(`${cleanBase}/v1/pair/claim`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      secret,
      device: deviceName,
      platform,
      nonce,
    }),
  });

  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Falha ao iniciar pareamento (${resp.status}): ${text || resp.statusText}`);
  }

  const data = (await resp.json()) as {
    requestId: string;
    code: string;
    expiresInSec?: number;
  };

  if (data.code !== expectedCode) {
    throw new Error(
      `Divergência de segurança no código HMAC (local ${expectedCode} ≠ servidor ${data.code}). Pareamento abortado.`,
    );
  }

  return {
    requestId: data.requestId,
    code: data.code,
    expiresInSec: Math.max(15, data.expiresInSec ?? 120),
    serverUrl: cleanBase,
  };
}

export async function pollPairingV2(
  baseUrl: string,
  requestId: string,
  secret: string,
): Promise<PairingPollResponse> {
  assertFetchRouteTlsSafe(baseUrl);
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const resp = await fetch(`${cleanBase}/v1/pair/claim/${encodeURIComponent(requestId)}`, {
    method: 'GET',
    headers: { 'X-Pair-Secret': secret },
  });
  if (!resp.ok) {
    throw new Error(`Erro ao consultar aprovação (${resp.status})`);
  }
  return (await resp.json()) as PairingPollResponse;
}

export async function ackPairingV2(
  baseUrl: string,
  requestId: string,
  secret: string,
): Promise<boolean> {
  assertFetchRouteTlsSafe(baseUrl);
  const cleanBase = baseUrl.replace(/\/+$/, '');
  const resp = await fetch(`${cleanBase}/v1/pair/claim/${encodeURIComponent(requestId)}/ack`, {
    method: 'POST',
    headers: { 'X-Pair-Secret': secret },
  });
  return resp.ok;
}

// ---------------------------------------------------------------------------
// Adobe XMP Sidecar Generator (Lightroom / Darktable / Capture One / Obtura)
// ---------------------------------------------------------------------------

export interface XmpSidecarInput {
  id: string;
  fileName: string;
  capturedAtIso: string;
  cameraMake: string;
  cameraModel: string;
  lensLabel: string;
  physicalFocalMm: number;
  equiv35mm: number;
  apertureF: number;
  iso: number;
  shutterSpeedSec: number;
  evCompensation: number;
  whiteBalanceKelvin: number;
  focusDistanceMeters: number | null;
  hyperfocalMeters: number;
  dofRangeLabel: string;
  captureFormat: string;
  recipeName: string;
  recipeShortCode: string;
  sha256: string;
  locationLabel?: string;
  spotName?: string;
  gpsLatitude?: number;
  gpsLongitude?: number;
  gpsAltitudeM?: number;
  solarPhase?: string;
  critiqueScore?: number;
  keywords?: string[];
  fieldNotes?: string;
}

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function formatExposureRational(sec: number): string {
  if (sec <= 0) return '1/100';
  if (sec < 0.5) {
    return `1/${Math.max(1, Math.round(1 / sec))}`;
  }
  return `${Math.round(sec * 10)}/10`;
}

export function generateXmpSidecar(input: XmpSidecarInput): string {
  const keywords = (input.keywords ?? []).filter(Boolean);
  const keywordLines = keywords
    .map((k) => `          <rdf:li>${escapeXml(k)}</rdf:li>`)
    .join('\n');

  const gpsAttrs =
    typeof input.gpsLatitude === 'number' && typeof input.gpsLongitude === 'number'
      ? `\n      exif:GPSLatitude="${input.gpsLatitude.toFixed(6)}"\n      exif:GPSLongitude="${input.gpsLongitude.toFixed(6)}"${
          typeof input.gpsAltitudeM === 'number'
            ? `\n      exif:GPSAltitude="${Math.round(input.gpsAltitudeM)}/1"`
            : ''
        }`
      : '';

  return `<?xml version="1.0" encoding="UTF-8"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Obtura Pro Camera 0.1.0">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="${escapeXml(input.fileName)}"
      xmlns:tiff="http://ns.adobe.com/tiff/1.0/"
      xmlns:exif="http://ns.adobe.com/exif/1.0/"
      xmlns:aux="http://ns.adobe.com/exif/1.0/aux/"
      xmlns:xmp="http://ns.adobe.com/xap/1.0/"
      xmlns:dc="http://purl.org/dc/elements/1.1/"
      xmlns:obtura="https://selfstream.org/ns/obtura/1.0/"
      tiff:Make="${escapeXml(input.cameraMake)}"
      tiff:Model="${escapeXml(input.cameraModel)}"
      aux:Lens="${escapeXml(input.lensLabel)}"
      exif:ExposureTime="${formatExposureRational(input.shutterSpeedSec)}"
      exif:FNumber="${Math.round(input.apertureF * 10)}/10"
      exif:FocalLength="${Math.round(input.physicalFocalMm * 10)}/10"
      exif:FocalLengthIn35mmFilm="${Math.round(input.equiv35mm)}"
      exif:ExposureBiasValue="${Math.round(input.evCompensation * 10)}/10"
      exif:DateTimeOriginal="${escapeXml(input.capturedAtIso)}"${gpsAttrs}
      xmp:CreatorTool="Obtura Pro Camera (org.selfstream.obtura)"
      obtura:CaptureId="${escapeXml(input.id)}"
      obtura:Format="${escapeXml(input.captureFormat)}"
      obtura:WhiteBalanceKelvin="${Math.round(input.whiteBalanceKelvin)}"
      obtura:FocusDistanceMeters="${input.focusDistanceMeters !== null ? input.focusDistanceMeters.toFixed(2) : 'auto'}"
      obtura:HyperfocalMeters="${input.hyperfocalMeters.toFixed(2)}"
      obtura:DofRange="${escapeXml(input.dofRangeLabel)}"
      obtura:RecipeName="${escapeXml(input.recipeName)}"
      obtura:RecipeCode="${escapeXml(input.recipeShortCode)}"
      obtura:Sha256="${escapeXml(input.sha256)}"${
        input.locationLabel ? `\n      obtura:Location="${escapeXml(input.locationLabel)}"` : ''
      }${input.spotName ? `\n      obtura:AtlasSpot="${escapeXml(input.spotName)}"` : ''}${
        input.solarPhase ? `\n      obtura:SolarPhase="${escapeXml(input.solarPhase)}"` : ''
      }${
        typeof input.critiqueScore === 'number'
          ? `\n      obtura:CritiqueScore="${Math.round(input.critiqueScore)}"`
          : ''
      }>
      <exif:ISOSpeedRatings>
        <rdf:Seq>
          <rdf:li>${Math.round(input.iso)}</rdf:li>
        </rdf:Seq>
      </exif:ISOSpeedRatings>
      <dc:description>
        <rdf:Alt>
          <rdf:li xml:lang="x-default">${escapeXml(input.fieldNotes ?? '')}</rdf:li>
        </rdf:Alt>
      </dc:description>
      <dc:subject>
        <rdf:Bag>
${keywordLines}
        </rdf:Bag>
      </dc:subject>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
`;
}
