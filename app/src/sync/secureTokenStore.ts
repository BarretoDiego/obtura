import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const SECURE_STORE_KEY = 'obtura.pairing.credentials.v2';

export interface StoredPairingCredentials {
  serverUrl: string;
  token: string;
  deviceId: string;
  serverName: string;
}

/**
 * In-memory-only credential store used on Web (never writes Bearer tokens to localStorage)
 * and as a fast cache on native after secure persistence succeeds.
 */
let inMemoryCredentials: StoredPairingCredentials | null = null;

function normalizeOrigin(url: string): string {
  try {
    return new URL(url.trim()).origin.toLowerCase();
  } catch {
    return url.trim().replace(/\/+$/, '').toLowerCase();
  }
}

export function isSameServerOrigin(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  return normalizeOrigin(a) === normalizeOrigin(b);
}

/**
 * Persists credentials securely BEFORE Pairing v2 ACK:
 * - Native (Android/iOS): writes to Android Keystore / iOS Keychain via `expo-secure-store`.
 *   Returns `false` if secure persistence fails so the caller will NOT ACK the pairing claim.
 * - Web: stores strictly in memory (never written to `localStorage`).
 */
export async function saveSecureCredentials(
  creds: StoredPairingCredentials,
): Promise<boolean> {
  const normalized: StoredPairingCredentials = {
    serverUrl: creds.serverUrl.trim().replace(/\/+$/, ''),
    token: creds.token.trim(),
    deviceId: creds.deviceId.trim(),
    serverName: creds.serverName.trim(),
  };

  if (!normalized.serverUrl || !normalized.token) {
    return false;
  }

  if (Platform.OS === 'web') {
    inMemoryCredentials = normalized;
    return true;
  }

  try {
    await SecureStore.setItemAsync(SECURE_STORE_KEY, JSON.stringify(normalized));
    inMemoryCredentials = normalized;
    return true;
  } catch {
    return false;
  }
}

export async function loadSecureCredentials(): Promise<StoredPairingCredentials | null> {
  if (Platform.OS === 'web') {
    return inMemoryCredentials;
  }

  try {
    const raw = await SecureStore.getItemAsync(SECURE_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredPairingCredentials>;
    if (
      typeof parsed.serverUrl === 'string' &&
      typeof parsed.token === 'string' &&
      parsed.serverUrl.trim() &&
      parsed.token.trim()
    ) {
      inMemoryCredentials = {
        serverUrl: parsed.serverUrl.trim().replace(/\/+$/, ''),
        token: parsed.token.trim(),
        deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : 's24-obtura',
        serverName: typeof parsed.serverName === 'string' ? parsed.serverName : 'Obtura Companion',
      };
      return inMemoryCredentials;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearSecureCredentials(): Promise<void> {
  inMemoryCredentials = null;
  if (Platform.OS === 'web') return;

  try {
    await SecureStore.deleteItemAsync(SECURE_STORE_KEY);
  } catch {
    // Best-effort cleanup
  }
}
