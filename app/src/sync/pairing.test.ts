import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  assertFetchRouteTlsSafe,
  classifyTlsRoutePolicy,
  computePairingCodeV2,
  formatPairingCode,
  generateXmpSidecar,
  parsePairingUri,
  selectBestFetchPairingRoute,
  sha256HexString,
} from './pairing.ts';

describe('SelfStream Pairing v2 HMAC-SHA256 & QR Contract', () => {
  it('matches the mandatory Pairing v2 test vector 625877', () => {
    const code = computePairingCodeV2(
      '00112233445566778899aabbccddeeff',
      '0123456789abcdef',
    );
    assert.equal(code, '625877');
    assert.equal(formatPairingCode(code), '625 877');
  });

  it('computes standard SHA-256 digests cleanly in pure JS', () => {
    assert.equal(
      sha256HexString('abc'),
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('parses a valid obtura://pair?v=2 URI with multiple mesh & LAN routes and selects system-tls first', () => {
    const fp = 'a'.repeat(64);
    const uri =
      `obtura://pair?v=2&name=Obtura%20HomeLab&pair=00112233445566778899aabbccddeeff` +
      `&url=${encodeURIComponent('https://homelab.example-tailnet.ts.net:8600')}` +
      `&url=${encodeURIComponent('https://192.168.1.50:8600')}` +
      `&fp=${fp}`;

    const parsed = parsePairingUri(uri);
    assert.equal(parsed.scheme, 'obtura');
    assert.equal(parsed.version, 2);
    assert.equal(parsed.name, 'Obtura HomeLab');
    assert.equal(parsed.urls.length, 2);
    assert.equal(parsed.routes[0].policy, 'system-tls');
    assert.equal(parsed.routes[0].requiresFingerprint, false);
    assert.equal(parsed.routes[1].policy, 'pinned-lan-fingerprint');
    assert.equal(parsed.routes[1].requiresFingerprint, true);
    assert.equal(parsed.fingerprint, fp);

    const best = selectBestFetchPairingRoute(parsed);
    assert.equal(best.policy, 'system-tls');
    assert.equal(best.url, 'https://homelab.example-tailnet.ts.net:8600');
  });

  it('rejects LAN-only pairing URIs missing fp, non-v2 URIs, and cleartext http:// non-loopback URIs', () => {
    assert.throws(() =>
      parsePairingUri(
        'obtura://pair?v=2&pair=00112233445566778899aabbccddeeff&url=https://192.168.0.10:8600',
      ),
    );
    assert.throws(() =>
      parsePairingUri(
        'obtura://pair?v=1&pair=00112233445566778899aabbccddeeff&url=https://homelab.example.org:8600',
      ),
    );
    assert.throws(() =>
      parsePairingUri(
        'obtura://pair?v=2&pair=00112233445566778899aabbccddeeff&url=http://192.168.0.10:8600',
      ),
    );
    assert.throws(() =>
      parsePairingUri(
        'obtura://pair?v=2&pair=00112233445566778899aabbccddeeff&url=http://homelab.example.ts.net:8600',
      ),
    );
  });
});

describe('TLS Route Policy & JS Fetch Enforcement (Tailscale Easy & Headscale + Caddy)', () => {
  it('assigns system-tls to Tailscale *.ts.net and Headscale custom domains and allows JS fetch', () => {
    const ts = assertFetchRouteTlsSafe('https://homelab.example.ts.net:8600');
    assert.equal(ts.policy, 'system-tls');
    assert.equal(ts.requiresFingerprint, false);

    const headscale = assertFetchRouteTlsSafe('https://obtura.mesh.example.org:8600');
    assert.equal(headscale.policy, 'system-tls');
    assert.equal(headscale.requiresFingerprint, false);

    const localDev = assertFetchRouteTlsSafe('http://127.0.0.1:4600');
    assert.equal(localDev.policy, 'insecure-http-local');
  });

  it('classifies RFC1918, CGNAT 100.64/10, and .local as pinned-lan-fingerprint and blocks silent unpinned JS fetch', () => {
    const lan = classifyTlsRoutePolicy('https://192.168.10.22:8600');
    assert.equal(lan.policy, 'pinned-lan-fingerprint');
    assert.equal(lan.requiresFingerprint, true);
    assert.equal(lan.allowedOverJsFetch, false);
    assert.throws(() => assertFetchRouteTlsSafe('https://192.168.10.22:8600'), /pinagem de certificado TLS/i);

    const cgnat = classifyTlsRoutePolicy('https://100.88.14.9:8600');
    assert.equal(cgnat.policy, 'pinned-lan-fingerprint');
    assert.equal(cgnat.routeKind, 'cgnat-ip');
    assert.throws(() => assertFetchRouteTlsSafe('https://100.88.14.9:8600'), /Tailscale/i);

    const mdns = classifyTlsRoutePolicy('https://homelab.local:8600');
    assert.equal(mdns.policy, 'pinned-lan-fingerprint');
    assert.equal(mdns.routeKind, 'mdns-local');
    assert.throws(() => assertFetchRouteTlsSafe('https://homelab.local:8600'), /Headscale/i);
  });

  it('rejects cleartext http:// on non-loopback hosts', () => {
    const bad = classifyTlsRoutePolicy('http://192.168.1.50:4600');
    assert.equal(bad.policy, 'rejected-cleartext');
    assert.throws(() => assertFetchRouteTlsSafe('http://192.168.1.50:4600'), /HTTP sem TLS bloqueada/i);
    assert.throws(() => assertFetchRouteTlsSafe('http://obtura.example.org:8600'), /HTTP sem TLS bloqueada/i);
  });
});

describe('Adobe XMP Sidecar Generator', () => {
  it('generates valid XML with EXIF, Optics, DOF, Recipe, GPS, and IPTC metadata', () => {
    const xmp = generateXmpSidecar({
      id: 'cap-001',
      fileName: 'OBT_20261227_201500.dng',
      capturedAtIso: '2026-12-27T20:15:00.000Z',
      cameraMake: 'Samsung',
      cameraModel: 'Galaxy S24',
      lensLabel: 'Principal 24mm f/1.8',
      physicalFocalMm: 5.4,
      equiv35mm: 24,
      apertureF: 1.8,
      iso: 800,
      shutterSpeedSec: 1 / 60,
      evCompensation: -0.7,
      whiteBalanceKelvin: 3600,
      focusDistanceMeters: 2.5,
      hyperfocalMeters: 2.38,
      dofRangeLabel: '1.2m → ∞',
      captureFormat: 'raw+jpeg',
      recipeName: 'CineStill 800T',
      recipeShortCode: 'C800T',
      sha256: 'b'.repeat(64),
      locationLabel: 'Av. Paulista, São Paulo',
      spotName: 'MASP & Vão Livre',
      gpsLatitude: -23.5614,
      gpsLongitude: -46.6559,
      gpsAltitudeM: 815,
      solarPhase: 'Noturna · Neon SP',
      critiqueScore: 92,
      keywords: ['rua-sp', 'paulista', 'neon', 'raw-dng'],
      fieldNotes: 'Reflexo no asfalto pós-garoa & silhueta cruzando o vão.',
    });

    assert.ok(xmp.includes('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(xmp.includes('tiff:Model="Galaxy S24"'));
    assert.ok(xmp.includes('exif:ExposureTime="1/60"'));
    assert.ok(xmp.includes('obtura:RecipeCode="C800T"'));
    assert.ok(xmp.includes('obtura:DofRange="1.2m → ∞"'));
    assert.ok(xmp.includes('exif:GPSLatitude="-23.561400"'));
    assert.ok(xmp.includes('<rdf:li>paulista</rdf:li>'));
    assert.ok(xmp.includes('pós-garoa &amp; silhueta'));
  });
});
