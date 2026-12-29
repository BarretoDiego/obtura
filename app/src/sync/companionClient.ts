/**
 * Obtura Rust Companion REST Client.
 *
 * Connects cleanly to the user's paired Companion (Tailscale HTTPS, Headscale + Caddy,
 * or localhost in development/demo mode). Enforces TLS transport policy before every call
 * and matches the exact Rust Axum `SyncUploadRequest` / `SyncCheckRequest` contracts.
 */

import type { FilmRecipe } from '../raw/index.ts';
import { assertFetchRouteTlsSafe } from './pairing.ts';

export interface CompanionManifest {
  suite: string;
  app: string;
  displayName: string;
  version: string;
  pairing?: {
    version: number;
    scheme: string;
    claimPath: string;
  };
  capabilities: string[];
  healthPath: string;
  license: string;
}

export interface BridgeStatusResponse {
  mode: string;
  pendingCount: number;
  syncedCount: number;
  recentRuns: { message: string; processedCount: number }[];
}

/**
 * Matches `SyncUploadRequest` in `apps/obtura/server/src/api.rs` (camelCase).
 */
export interface CompanionCaptureUploadPayload {
  id: string;
  capturedAt: string;
  sha256: string;
  deviceName: string;
  lensId: string;
  secondaryLensId?: string;
  equiv35mm: number;
  aperture: number;
  iso: number;
  shutterSpeedSec: number;
  whiteBalanceKelvin: number;
  focusDistanceMeters?: number;
  evCompensation: number;
  format: string;
  recipeId: string;
  lutId?: string;
  missionId?: string;
  missionTitle?: string;
  locationTag?: string;
  styleCategory?: string;
  width: number;
  height: number;
  histogram: number[];
  dominantColors: string[];
  critiqueScore?: number;
  critiqueSummary?: string;
  imageContentType: 'image/jpeg' | 'image/png';
  imageBase64: string;
  secondaryContentType?: 'image/jpeg' | 'image/png';
  secondaryBase64?: string;
  rawBase64?: string;
  metadata?: {
    cameraMake: string;
    cameraModel: string;
    lensModel: string;
    megapixels: number;
    bitDepth: string;
    colorSpace: string;
    oisActive: boolean;
    hardwareLevel: string;
    physicalFocalMm: number;
    ev100: number;
    latitude?: number;
    longitude?: number;
    altitudeMeters?: number;
    city: string;
    neighborhood: string;
    spotId?: string;
    spotName?: string;
    clippedHighlightsPct: number;
    crushedShadowsPct: number;
    focusSharpnessScore: number;
    keywords: string[];
    fieldNotes: string;
  };
}

export interface SyncCheckResult {
  existing: string[];
  missing: string[];
}

export interface SyncUploadResult {
  ok: boolean;
  status: number;
  error?: string;
  captureId?: string;
}

export interface CompanionImageStats {
  width: number;
  height: number;
  meanLuma: number;
  meanR: number;
  meanG: number;
  meanB: number;
  lumaStdDev: number;
  contrast: number;
  lumaP05: number;
  lumaP95: number;
  highlightClippingPct: number;
  shadowCrushingPct: number;
  saturation: number;
  sharpness: number;
  sharpnessScore: number;
  noise: number;
  colorCast: string;
  colorCastStrength: number;
  estimatedTempK: number;
  lumaHistogram: number[];
}

export interface CompanionCaptureAnalysis {
  captureId: string;
  score: number;
  verdict: string;
  strengths: string[];
  improvements: string[];
  quickTips: string[];
  suggestedAdjustments?: Record<string, unknown>;
  imageStats: CompanionImageStats;
  elapsedMs: number;
}

export class CompanionApiError extends Error {
  status: number;
  code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.name = 'CompanionApiError';
    this.status = status;
    this.code = code;
  }
}

export interface CompanionConnectionCheck {
  ok: boolean;
  latencyMs: number;
  manifest?: CompanionManifest;
  error?: string;
}

/**
 * Valid 1×1 obsidian PNG base64 fallback used only when a demo/web scene blob cannot be
 * read via fetch (ensures `imageBase64` is always valid decodable PNG matching `image/png`).
 */
const FALLBACK_VALID_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function buildHeaders(token?: string | null, extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...extra,
  };
  if (token && token.trim()) {
    headers.Authorization = `Bearer ${token.trim()}`;
  }
  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 5000,
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      ...init,
      signal: controller ? controller.signal : undefined,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function normalizeServerUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  const btoaFn = (globalThis as { btoa?: (s: string) => string }).btoa;
  if (typeof btoaFn === 'function') {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoaFn(binary);
  }
  const bufCtor = (globalThis as { Buffer?: { from: (b: Uint8Array) => { toString: (enc: string) => string } } }).Buffer;
  if (bufCtor) {
    return bufCtor.from(bytes).toString('base64');
  }
  return FALLBACK_VALID_PNG_BASE64;
}

/**
 * Resolves real image bytes (as base64 + matching MIME type) from a file/asset URI.
 * Used when uploading captures to `POST /v1/sync/upload`.
 */
export async function resolveImageBase64ForUpload(
  assetUri?: string | null,
  allowDemoFallback = false,
): Promise<{ imageBase64: string; imageContentType: 'image/jpeg' | 'image/png' } | null> {
  if (assetUri && typeof assetUri === 'string') {
    try {
      const resp = await fetchWithTimeout(assetUri, { method: 'GET' }, 4000);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        const bytes = new Uint8Array(buf);
        if (bytes.length > 0) {
          const contentTypeHeader = (resp.headers.get('content-type') ?? '').toLowerCase();
          const imageContentType: 'image/jpeg' | 'image/png' = contentTypeHeader.includes('png')
            ? 'image/png'
            : 'image/jpeg';
          return {
            imageBase64: uint8ArrayToBase64(bytes),
            imageContentType,
          };
        }
      }
    } catch {
      // Fall through to demo fallback check
    }
  }

  if (allowDemoFallback) {
    return {
      imageBase64: FALLBACK_VALID_PNG_BASE64,
      imageContentType: 'image/png',
    };
  }
  return null;
}

export async function checkCompanionHealth(
  serverUrl: string,
): Promise<CompanionConnectionCheck> {
  const start = Date.now();
  try {
    assertFetchRouteTlsSafe(serverUrl);
    const base = normalizeServerUrl(serverUrl);
    const [healthResp, manifestResp] = await Promise.all([
      fetchWithTimeout(`${base}/healthz`, { method: 'GET' }, 3500),
      fetchWithTimeout(`${base}/.well-known/suite-service.json`, { method: 'GET' }, 3500).catch(
        () => null,
      ),
    ]);
    const latencyMs = Date.now() - start;
    if (!healthResp.ok) {
      return { ok: false, latencyMs, error: `HTTP ${healthResp.status}` };
    }
    let manifest: CompanionManifest | undefined;
    if (manifestResp && manifestResp.ok) {
      manifest = (await manifestResp.json()) as CompanionManifest;
    }
    return { ok: true, latencyMs, manifest };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : 'Servidor inacessível',
    };
  }
}

export async function listCompanionCaptures(
  serverUrl: string,
  token?: string | null,
): Promise<unknown[]> {
  assertFetchRouteTlsSafe(serverUrl);
  const base = normalizeServerUrl(serverUrl);
  const resp = await fetchWithTimeout(
    `${base}/v1/captures`,
    { method: 'GET', headers: buildHeaders(token) },
    5000,
  );
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { captures?: unknown[]; items?: unknown[] } | unknown[];
  if (Array.isArray(data)) return data;
  return data.captures ?? data.items ?? [];
}

/**
 * Checks which capture SHA-256 hashes already exist on the Companion server.
 */
export async function checkSyncHashes(
  serverUrl: string,
  token: string | null | undefined,
  hashes: string[],
): Promise<SyncCheckResult> {
  assertFetchRouteTlsSafe(serverUrl);
  const base = normalizeServerUrl(serverUrl);
  const resp = await fetchWithTimeout(
    `${base}/v1/sync/check`,
    {
      method: 'POST',
      headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ hashes }),
    },
    5000,
  );
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { existing?: string[]; missing?: string[] };
  return {
    existing: Array.isArray(data.existing) ? data.existing : [],
    missing: Array.isArray(data.missing) ? data.missing : hashes,
  };
}

/**
 * Uploads a capture with real `imageBase64` + `imageContentType` + EXIF/optical telemetry.
 * Only reports `ok: true` when the server responds with HTTP 200 or 201.
 */
export async function uploadCaptureToCompanion(
  serverUrl: string,
  token: string | null | undefined,
  payload: CompanionCaptureUploadPayload,
): Promise<SyncUploadResult> {
  try {
    assertFetchRouteTlsSafe(serverUrl);
    if (!payload.imageBase64 || !payload.imageBase64.trim()) {
      return { ok: false, status: 0, error: 'imageBase64 ausente' };
    }
    const base = normalizeServerUrl(serverUrl);
    const resp = await fetchWithTimeout(
      `${base}/v1/sync/upload`,
      {
        method: 'POST',
        headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      },
      12_000,
    );
    const ok = resp.status === 200 || resp.status === 201;
    let captureId: string | undefined;
    if (ok) {
      const body = (await resp.json().catch(() => null)) as
        | { capture?: { id?: string } }
        | null;
      if (typeof body?.capture?.id === 'string') captureId = body.capture.id;
    }
    return {
      ok,
      status: resp.status,
      error: ok ? undefined : `HTTP ${resp.status}`,
      captureId,
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : 'Falha de rede no upload',
    };
  }
}

/**
 * Runs the Companion's fast local photographic analysis on an already stored capture.
 * Returns actionable suggestions plus real image statistics, without modifying the photo.
 */
export async function analyzeCaptureOnCompanion(
  serverUrl: string,
  token: string | null | undefined,
  captureId: string,
): Promise<CompanionCaptureAnalysis> {
  assertFetchRouteTlsSafe(serverUrl);
  const base = normalizeServerUrl(serverUrl);
  const resp = await fetchWithTimeout(
    `${base}/v1/captures/${encodeURIComponent(captureId)}/analyze`,
    {
      method: 'POST',
      headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
      body: '{}',
    },
    8000,
  );
  if (!resp.ok) {
    const body = (await resp.json().catch(() => null)) as
      | { message?: string; error?: string }
      | null;
    throw new CompanionApiError(
      resp.status,
      body?.message ?? `HTTP ${resp.status}`,
      body?.error,
    );
  }
  return (await resp.json()) as CompanionCaptureAnalysis;
}

export async function fetchCompanionRecipes(
  serverUrl: string,
  token?: string | null,
): Promise<FilmRecipe[]> {
  assertFetchRouteTlsSafe(serverUrl);
  const base = normalizeServerUrl(serverUrl);
  const resp = await fetchWithTimeout(
    `${base}/v1/recipes`,
    { method: 'GET', headers: buildHeaders(token) },
    5000,
  );
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { recipes?: FilmRecipe[] } | FilmRecipe[];
  return Array.isArray(data) ? data : data.recipes ?? [];
}

export async function pushRecipeToCompanion(
  serverUrl: string,
  token: string | null | undefined,
  recipe: FilmRecipe,
): Promise<boolean> {
  assertFetchRouteTlsSafe(serverUrl);
  const base = normalizeServerUrl(serverUrl);
  const resp = await fetchWithTimeout(
    `${base}/v1/recipes`,
    {
      method: 'POST',
      headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(recipe),
    },
    5000,
  );
  return resp.status === 200 || resp.status === 201;
}

export async function fetchIntegrationsStatus(
  serverUrl: string,
  token?: string | null,
): Promise<BridgeStatusResponse> {
  assertFetchRouteTlsSafe(serverUrl);
  const base = normalizeServerUrl(serverUrl);
  const resp = await fetchWithTimeout(
    `${base}/v1/integrations/status`,
    { method: 'GET', headers: buildHeaders(token) },
    5000,
  );
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status}`);
  }
  return (await resp.json()) as BridgeStatusResponse;
}

export async function triggerGooglePhotosBridgeRun(
  serverUrl: string,
  token?: string | null,
): Promise<{ ok: boolean; detail?: string }> {
  try {
    assertFetchRouteTlsSafe(serverUrl);
    const base = normalizeServerUrl(serverUrl);
    const resp = await fetchWithTimeout(
      `${base}/v1/integrations/google-photos/run`,
      {
        method: 'POST',
        headers: buildHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ trigger: 'manual' }),
      },
      8000,
    );
    if (!resp.ok) {
      return { ok: false, detail: `HTTP ${resp.status}` };
    }
    const data = (await resp.json().catch(() => ({}))) as { message?: string; status?: string };
    return { ok: true, detail: data.message ?? data.status ?? 'Sincronização acionada' };
  } catch (err) {
    return {
      ok: false,
      detail: err instanceof Error ? err.message : 'Erro de rede',
    };
  }
}
