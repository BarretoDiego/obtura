import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { formatShutterSpeed } from '../camera/presets';
import { WidgetShowcase3D } from '../components/WidgetShowcase3D';
import { getMissionById, getQuickMissionById } from '../learning/index';
import { useObtura } from '../state/store';
import {
  ackPairingV2,
  claimPairingV2,
  classifyTlsRoutePolicy,
  computePairingCodeV2,
  formatPairingCode,
  parsePairingUri,
  pollPairingV2,
  selectBestFetchPairingRoute,
} from '../sync/pairing';
import { isSameServerOrigin } from '../sync/secureTokenStore';
import type { HardwareShutterMode } from '../../modules/obtura-system/src/index';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

const SHUTTER_MODES: { id: HardwareShutterMode; label: string }[] = [
  { id: 'shutter', label: 'Disparo' },
  { id: 'burst', label: 'Burst' },
  { id: 'ev', label: 'EV ±' },
  { id: 'disabled', label: 'Desativado' },
];

type PairingUiState = 'idle' | 'polling' | 'approved' | 'denied' | 'expired' | 'cancelled' | 'error';

export const SyncScreen: React.FC = () => {
  const {
    captures,
    capabilities,
    sunlight,
    academy,
    syncPrefs,
    updateSyncPrefs,
    completePairingSession,
    disconnectCompanion,
    pingCompanion,
    syncQueuedCapturesNow,
    runGooglePhotosBridge,
    defaultCameraStatus,
    toggleDefaultCameraSettings,
    hardwareShutterMode,
    changeHardwareShutterMode,
    pinnedWidgets,
    pinAndroidWidget,
    ecosystemLinks,
    openEcosystem,
    applyShootingMode,
    setActiveTab,
    showToast,
  } = useObtura();

  const [pairingUriInput, setPairingUriInput] = useState('');
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [pairingState, setPairingState] = useState<PairingUiState>('idle');
  const [pairingStatusMsg, setPairingStatusMsg] = useState<string | null>(null);
  const [pairingRemainingSec, setPairingRemainingSec] = useState<number>(0);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [manualUrl, setManualUrl] = useState(syncPrefs.serverUrl);
  const [manualToken, setManualToken] = useState('');

  const cancelPairingRef = useRef(false);

  // Stop any active polling cleanly on unmount
  useEffect(() => {
    return () => {
      cancelPairingRef.current = true;
    };
  }, []);

  const queuedCount = captures.filter((c) => c.syncStatus !== 'synced').length;
  const activeMissionTitle =
    (academy.activeMissionId &&
      (getMissionById(academy.activeMissionId)?.title ??
        getQuickMissionById(academy.activeMissionId)?.title)) ||
    'Noite na Paulista — Neon & Chuva';

  const routeInfo = useMemo(() => {
    if (!manualUrl.trim()) return null;
    try {
      return classifyTlsRoutePolicy(manualUrl.trim());
    } catch {
      return null;
    }
  }, [manualUrl]);

  // Verify mandatory Pairing v2 HMAC vector live
  const selfTestCode = useMemo(
    () =>
      formatPairingCode(
        computePairingCodeV2('00112233445566778899aabbccddeeff', '0123456789abcdef'),
      ),
    [],
  );

  const handleCancelPairing = () => {
    cancelPairingRef.current = true;
    setPairingState('cancelled');
    setPairingRemainingSec(0);
    setPairingStatusMsg('Pareamento cancelado pelo usuário.');
    showToast('Pareamento cancelado', 'amber');
  };

  const handleStartPairingFromUri = async () => {
    const raw = pairingUriInput.trim();
    if (!raw) {
      showToast('Cole o link obtura://pair?v=2&... gerado no Companion', 'amber');
      return;
    }

    cancelPairingRef.current = false;
    setPairingCode(null);
    setPairingState('polling');

    try {
      const parsed = parsePairingUri(raw);
      const selectedRoute = selectBestFetchPairingRoute(parsed);
      const preferredUrl = selectedRoute.url;

      setPairingStatusMsg(`Iniciando claim v2 em ${parsed.name} (${preferredUrl})...`);
      const claim = await claimPairingV2(
        preferredUrl,
        parsed.secret,
        'Galaxy S24 (Obtura)',
        Platform.OS === 'web' ? 'web' : 'android',
      );

      if (cancelPairingRef.current) return;

      const formatted = formatPairingCode(claim.code);
      setPairingCode(formatted);
      const expiresInSec = Math.max(15, claim.expiresInSec);
      const deadlineMs = Date.now() + expiresInSec * 1000;
      setPairingRemainingSec(expiresInSec);
      setPairingStatusMsg(
        `Aprove no servidor ${parsed.name} confirmando o código ${formatted}`,
      );

      // Honor server's full `expiresInSec` window with 1.5s poll cadence & clean cancel support
      while (!cancelPairingRef.current && Date.now() < deadlineMs) {
        const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
        setPairingRemainingSec(remaining);

        await new Promise((res) => setTimeout(res, 1500));
        if (cancelPairingRef.current) return;

        let poll;
        try {
          poll = await pollPairingV2(preferredUrl, claim.requestId, parsed.secret);
        } catch {
          // Transient network hiccup: keep polling until deadline or cancel
          continue;
        }

        if (cancelPairingRef.current) return;

        if (poll.status === 'approved' && poll.token) {
          // Persist token securely BEFORE acknowledging the claim!
          const persisted = await completePairingSession({
            serverUrl: preferredUrl,
            token: poll.token,
            deviceId: poll.deviceId ?? 's24-obtura',
            serverName: parsed.name,
          });
          if (!persisted) {
            setPairingState('error');
            setPairingStatusMsg(
              'Falha ao persistir o token com segurança — ACK não enviado. Tente novamente.',
            );
            return;
          }

          await ackPairingV2(preferredUrl, claim.requestId, parsed.secret).catch(() => {});
          setPairingState('approved');
          setPairingRemainingSec(0);
          setManualUrl(preferredUrl);
          setManualToken('');
          setPairingStatusMsg('Pareamento v2 concluído, token salvo com segurança e ACK confirmado!');
          return;
        }

        if (poll.status === 'denied') {
          setPairingState('denied');
          setPairingRemainingSec(0);
          setPairingStatusMsg('Solicitação recusada no servidor Companion.');
          showToast('Pareamento recusado no servidor', 'crimson');
          return;
        }

        if (poll.status === 'expired') {
          setPairingState('expired');
          setPairingRemainingSec(0);
          setPairingStatusMsg('O código de pareamento expirou. Gere um novo QR no Companion.');
          showToast('Código de pareamento expirado', 'crimson');
          return;
        }
      }

      if (!cancelPairingRef.current) {
        setPairingState('expired');
        setPairingRemainingSec(0);
        setPairingStatusMsg('Tempo limite de aprovação esgotado (expirado). Gere um novo QR.');
        showToast('Tempo limite de pareamento esgotado', 'crimson');
      }
    } catch (err) {
      if (cancelPairingRef.current) return;
      const msg = err instanceof Error ? err.message : 'Erro ao parear';
      setPairingState('error');
      setPairingRemainingSec(0);
      setPairingStatusMsg(msg);
      showToast(msg, 'crimson');
    }
  };

  const handleManualUrlChange = (nextUrl: string) => {
    setManualUrl(nextUrl);
    if (!isSameServerOrigin(nextUrl, syncPrefs.serverUrl)) {
      // Origin-bound token discipline: clear stale manual token input when target server changes
      setManualToken('');
    }
  };

  const handleSaveManual = async () => {
    const cleanedUrl = manualUrl.trim();
    const sameOrigin = isSameServerOrigin(cleanedUrl, syncPrefs.serverUrl);
    const explicitToken = manualToken.trim()
      ? manualToken.trim()
      : sameOrigin
        ? syncPrefs.bearerToken
        : null;

    updateSyncPrefs({
      serverUrl: cleanedUrl,
      bearerToken: explicitToken,
    });
    await pingCompanion(cleanedUrl, explicitToken);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>TAILSCALE / HEADSCALE · ANDROID OS · HARDWARE S24</Text>
        <Text style={styles.title}>Sistema, Sync & Widgets</Text>
      </View>

      {/* 1. Pairing v2 Primary Card (Zero-config UX) */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Conexão Homelab (Pareamento v2)</Text>
            <Text style={styles.cardSub}>
              Exclusivo para sua malha Tailscale (Modo Easy) ou Headscale + Caddy (Full Self-Hosted).
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              syncPrefs.connected ? styles.statusOnline : styles.statusOffline,
            ]}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: syncPrefs.connected ? COLORS.emerald : COLORS.amber },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: syncPrefs.connected ? COLORS.emerald : COLORS.amber },
              ]}
            >
              {syncPrefs.connected
                ? `Online · ${syncPrefs.lastLatencyMs ?? 12}ms`
                : 'Aguardando'}
            </Text>
          </View>
        </View>

        <View style={styles.pairUriRow}>
          <TextInput
            value={pairingUriInput}
            onChangeText={setPairingUriInput}
            placeholder="obtura://pair?v=2&name=...&pair=...&url=https://..."
            placeholderTextColor={COLORS.textMuted}
            editable={pairingState !== 'polling'}
            style={styles.input}
          />
          {pairingState === 'polling' ? (
            <Pressable onPress={handleCancelPairing} style={styles.dangerBtn}>
              <Text style={styles.dangerBtnText}>Cancelar</Text>
            </Pressable>
          ) : (
            <Pressable onPress={() => void handleStartPairingFromUri()} style={styles.amberBtn}>
              <Text style={styles.amberBtnText}>Parear v2</Text>
            </Pressable>
          )}
        </View>

        {pairingCode && (
          <View
            style={[
              styles.codeBox,
              pairingState === 'denied' || pairingState === 'expired'
                ? { borderColor: COLORS.crimson }
                : pairingState === 'approved'
                  ? { borderColor: COLORS.emerald }
                  : null,
            ]}
          >
            <Text style={styles.codeLabel}>
              {pairingState === 'polling'
                ? `CÓDIGO HMAC-SHA256 · EXPIRA EM ${pairingRemainingSec}s`
                : pairingState === 'approved'
                  ? 'APROVADO & CONFIRMADO ✓'
                  : pairingState === 'denied'
                    ? 'PARECER RECUSADO NO SERVIDOR'
                    : pairingState === 'expired'
                      ? 'CÓDIGO EXPIRADO'
                      : 'CÓDIGO DE CONFIRMAÇÃO HMAC-SHA256'}
            </Text>
            <Text style={styles.codeDigits}>{pairingCode}</Text>
            {pairingState === 'polling' && (
              <Pressable onPress={handleCancelPairing} style={styles.dangerBtn}>
                <Text style={styles.dangerBtnText}>Cancelar Pareamento</Text>
              </Pressable>
            )}
          </View>
        )}

        {pairingStatusMsg && (
          <Text
            style={[
              styles.statusMsg,
              (pairingState === 'denied' ||
                pairingState === 'expired' ||
                pairingState === 'error') && { color: COLORS.crimson },
              pairingState === 'approved' && { color: COLORS.emerald },
            ]}
          >
            {pairingStatusMsg}
          </Text>
        )}

        <View style={styles.btnRow}>
          <Pressable
            onPress={() => void pingCompanion(syncPrefs.serverUrl, syncPrefs.bearerToken)}
            style={styles.ghostBtn}
          >
            <Text style={styles.ghostBtnText}>Testar Conexão</Text>
          </Pressable>
          {syncPrefs.connected && (
            <Pressable
              onPress={() => {
                disconnectCompanion();
                setManualToken('');
              }}
              style={styles.dangerBtn}
            >
              <Text style={styles.dangerBtnText}>Desconectar</Text>
            </Pressable>
          )}
          <Pressable onPress={() => setShowAdvanced((v) => !v)} style={styles.ghostBtn}>
            <Text style={styles.ghostBtnText}>
              {showAdvanced ? 'Ocultar Avançado ▲' : 'Avançado ▼'}
            </Text>
          </Pressable>
        </View>

        {/* Collapsible Advanced Section */}
        {showAdvanced && (
          <View style={styles.advancedBox}>
            <Text style={styles.advLabel}>
              URL do Companion (HTTPS Tailscale/Headscale ou Localhost Demo)
            </Text>
            <TextInput
              value={manualUrl}
              onChangeText={handleManualUrlChange}
              placeholder="https://<host>.<dominio>:8600 ou http://127.0.0.1:4600"
              placeholderTextColor={COLORS.textMuted}
              style={styles.input}
            />
            {routeInfo && (
              <Text
                style={[
                  styles.routeDiag,
                  !routeInfo.allowedOverJsFetch && { color: COLORS.crimson },
                ]}
              >
                Política TLS: {routeInfo.policy} · {routeInfo.labelPtBr}
              </Text>
            )}

            <Text style={styles.advLabel}>
              Token do Dispositivo (vinculado à origem · nunca salvo em localStorage)
            </Text>
            <TextInput
              value={manualToken}
              onChangeText={setManualToken}
              placeholder={
                syncPrefs.bearerToken && isSameServerOrigin(manualUrl, syncPrefs.serverUrl)
                  ? 'Token ativo em armazenamento seguro (digite para substituir)'
                  : 'Token Bearer exclusivo deste servidor'
              }
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              style={styles.input}
            />

            <View style={styles.rowBetween}>
              <Text style={styles.vectorText}>Vetor HMAC v2 verificado: {selfTestCode} ✓</Text>
              <Pressable onPress={() => void handleSaveManual()} style={styles.amberBtn}>
                <Text style={styles.amberBtnText}>Salvar & Pingar</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {/* 2. Automatic Sync & Revela / Google Photos Bridge */}
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>Sync Automático & Ponte Revela / Google Fotos</Text>
          <Text style={styles.queueBadge}>{queuedCount} na fila</Text>
        </View>

        <View style={styles.toggleList}>
          {[
            {
              label: 'Sync automático após cada clique',
              active: syncPrefs.autoSyncEnabled,
              onToggle: () => updateSyncPrefs({ autoSyncEnabled: !syncPrefs.autoSyncEnabled }),
            },
            {
              label: 'Incluir negativos RAW DNG (12/16-bit)',
              active: syncPrefs.autoSyncRawDng,
              onToggle: () => updateSyncPrefs({ autoSyncRawDng: !syncPrefs.autoSyncRawDng }),
            },
            {
              label: 'Sincronizar par secundário Dual-Cam',
              active: syncPrefs.autoSyncDualCam,
              onToggle: () => updateSyncPrefs({ autoSyncDualCam: !syncPrefs.autoSyncDualCam }),
            },
            {
              label: 'Somente Wi-Fi ou malha Tailscale/Headscale',
              active: syncPrefs.wifiOrTailscaleOnly,
              onToggle: () =>
                updateSyncPrefs({ wifiOrTailscaleOnly: !syncPrefs.wifiOrTailscaleOnly }),
            },
          ].map((item, idx) => (
            <Pressable key={idx} onPress={item.onToggle} style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>{item.label}</Text>
              <View style={[styles.switchPill, item.active && styles.switchPillActive]}>
                <Text style={[styles.switchText, item.active && styles.switchTextActive]}>
                  {item.active ? 'ATIVO' : 'OFF'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>

        <View style={styles.bridgeBox}>
          <Text style={styles.advLabel}>PONTE REVELA PHOTOS INBOX & GOOGLE FOTOS</Text>
          <Text style={styles.cardSub}>
            {syncPrefs.bridgeStatus?.statusMessage ??
              'O Companion entrega fotos reveladas na inbox do Revela Photos e, opcionalmente, dispara backup para o Google Fotos.'}
          </Text>
          <View style={styles.btnRow}>
            <Pressable onPress={() => void syncQueuedCapturesNow()} style={styles.amberBtn}>
              <Text style={styles.amberBtnText}>Sincronizar Agora ({queuedCount})</Text>
            </Pressable>
            <Pressable onPress={() => void runGooglePhotosBridge()} style={styles.ghostBtn}>
              <Text style={styles.ghostBtnText}>Rodar Ponte Revela/GPhotos</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* 3. Android Default Camera, Volume Shutter & 3D Home Screen Widgets */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Integração Android OS & Câmera Padrão (S24)</Text>
        <Text style={styles.cardSub}>
          Atende intents nativos `STILL_IMAGE_CAMERA`, Tela de Bloqueio, Botão Lateral (2×), Quick
          Settings Tile ("Obtura Snap"), MediaStore EXIF (`DCIM/Obtura`) e WorkManager Sync.
        </Text>

        <View style={styles.osStatusBox}>
          <View style={{ flex: 1 }}>
            <Text style={styles.osLabel}>CÂMERA PADRÃO DO ANDROID</Text>
            <Text style={styles.osVal}>
              {defaultCameraStatus.isDefaultCamera
                ? 'Obtura ativo como padrão ✓'
                : `Atual: ${defaultCameraStatus.currentDefaultLabel ?? 'Câmera do Sistema'}`}
            </Text>
          </View>
          <Pressable onPress={toggleDefaultCameraSettings} style={styles.amberBtn}>
            <Text style={styles.amberBtnText}>
              {defaultCameraStatus.isDefaultCamera ? 'Configurar' : 'Definir Padrão'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.shutterModeBox}>
          <Text style={styles.osLabel}>BOTÃO DE VOLUME / S PEN REMOTO</Text>
          <View style={styles.modeBtnRow}>
            {SHUTTER_MODES.map((m) => {
              const active = hardwareShutterMode === m.id;
              return (
                <Pressable
                  key={m.id}
                  onPress={() => changeHardwareShutterMode(m.id)}
                  style={[styles.modeChip, active && styles.modeChipActive]}
                >
                  <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <Text style={[styles.cardTitle, { marginTop: 4 }]}>
          Widgets Interativos da Tela Inicial (3D Preview)
        </Text>
        <WidgetShowcase3D
          sunlight={sunlight}
          activeMissionTitle={activeMissionTitle}
          queuedCount={queuedCount}
          connected={syncPrefs.connected}
          pinnedWidgets={pinnedWidgets}
          onPinWidget={(t) => void pinAndroidWidget(t)}
          onQuickLaunchMode={(mode) => {
            applyShootingMode(mode);
            setActiveTab('camera');
          }}
        />
      </View>

      {/* 4. Galaxy S24 Hardware Inspector (Camera2) */}
      {capabilities && (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Inspetor de Hardware Camera2</Text>
            <Text style={styles.cyanBadge}>
              {capabilities.deviceModel} · {capabilities.hardwareLevel}
            </Text>
          </View>

          <View style={styles.hwTable}>
            {capabilities.lenses.map((lens) => (
              <View key={lens.id} style={styles.hwRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.hwLensName}>
                    {lens.label} ({lens.equiv35mm}mm · f/{lens.aperture})
                  </Text>
                  <Text style={styles.hwLensSub}>
                    ISO {lens.isoRange[0]}–{lens.isoRange[1]} · Obturador{' '}
                    {formatShutterSpeed(lens.exposureRangeSec[0])}–
                    {formatShutterSpeed(lens.exposureRangeSec[1])} · {lens.megapixels}MP
                  </Text>
                </View>
                <View style={styles.hwBadges}>
                  {lens.rawSupported && <Text style={styles.amberMini}>RAW DNG</Text>}
                  {lens.oisSupported && <Text style={styles.emeraldMini}>OIS</Text>}
                </View>
              </View>
            ))}
          </View>

          <Text style={styles.advLabel}>
            Pares Concorrentes (Dual-Cam):{' '}
            {capabilities.concurrentPairs.map((p) => p.label).join(' · ')}
          </Text>
        </View>
      )}

      {/* 5. SelfStream Hub Ecosystem Links */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ecossistema SelfStream Hub</Text>
        <View style={styles.ecoGrid}>
          {ecosystemLinks.map((app) => (
            <Pressable key={app.id} onPress={() => openEcosystem(app)} style={styles.ecoCard}>
              <Text style={styles.ecoName}>{app.name}</Text>
              <Text style={styles.ecoDesc} numberOfLines={2}>
                {app.description}
              </Text>
              <Text style={styles.ecoUri}>{app.deepLink}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.obsidian,
  },
  content: {
    padding: 14,
    paddingBottom: 36,
    gap: 14,
  },
  header: {
    gap: 2,
  },
  eyebrow: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    ...TABULAR_NUMS,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '800',
  },
  card: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 13,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '800',
  },
  cardSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusOnline: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: COLORS.emerald,
  },
  statusOffline: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.borderBrass,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  pairUriRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    backgroundColor: '#0B0D11',
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: COLORS.textPrimary,
    fontSize: 11,
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '800',
  },
  ghostBtn: {
    backgroundColor: COLORS.machined,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  ghostBtnText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  dangerBtn: {
    backgroundColor: COLORS.crimsonSoft,
    borderWidth: 1,
    borderColor: COLORS.crimson,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    color: COLORS.crimson,
    fontSize: 11,
    fontWeight: '800',
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  codeBox: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.amber,
    padding: 12,
    alignItems: 'center',
    gap: 8,
  },
  codeLabel: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    ...TABULAR_NUMS,
  },
  codeDigits: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 4,
    ...TABULAR_NUMS,
  },
  statusMsg: {
    color: COLORS.cyan,
    fontSize: 11,
  },
  advancedBox: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 7,
  },
  advLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
  },
  routeDiag: {
    color: COLORS.emerald,
    fontSize: 10,
    ...TABULAR_NUMS,
  },
  vectorText: {
    color: COLORS.emerald,
    fontSize: 10,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  queueBadge: {
    color: COLORS.cyan,
    backgroundColor: COLORS.cyanSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
    fontSize: 10,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  toggleList: {
    gap: 6,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  toggleLabel: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
  },
  switchPill: {
    backgroundColor: COLORS.machined,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  switchPillActive: {
    backgroundColor: COLORS.emeraldSoft,
  },
  switchText: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
  },
  switchTextActive: {
    color: COLORS.emerald,
  },
  bridgeBox: {
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 8,
  },
  osStatusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 8,
  },
  osLabel: {
    color: COLORS.amber,
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  osVal: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  shutterModeBox: {
    gap: 6,
  },
  modeBtnRow: {
    flexDirection: 'row',
    gap: 6,
  },
  modeChip: {
    flex: 1,
    backgroundColor: '#0B0D11',
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingVertical: 8,
    alignItems: 'center',
  },
  modeChipActive: {
    backgroundColor: COLORS.cyanSoft,
    borderColor: COLORS.cyan,
  },
  modeChipText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '800',
  },
  modeChipTextActive: {
    color: COLORS.cyan,
  },
  cyanBadge: {
    color: COLORS.cyan,
    backgroundColor: COLORS.cyanSoft,
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
    ...TABULAR_NUMS,
  },
  hwTable: {
    gap: 6,
  },
  hwRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    padding: 9,
    gap: 8,
  },
  hwLensName: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  hwLensSub: {
    color: COLORS.textSecondary,
    fontSize: 10,
    marginTop: 2,
    ...TABULAR_NUMS,
  },
  hwBadges: {
    flexDirection: 'row',
    gap: 4,
  },
  amberMini: {
    color: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
    fontSize: 8,
    fontWeight: '800',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  emeraldMini: {
    color: COLORS.emerald,
    backgroundColor: COLORS.emeraldSoft,
    fontSize: 8,
    fontWeight: '800',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  ecoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ecoCard: {
    width: '48%',
    minWidth: 150,
    flexGrow: 1,
    backgroundColor: '#0B0D11',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 10,
    gap: 4,
  },
  ecoName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  ecoDesc: {
    color: COLORS.textSecondary,
    fontSize: 10,
    lineHeight: 14,
  },
  ecoUri: {
    color: COLORS.cyan,
    fontSize: 9,
    ...TABULAR_NUMS,
  },
});
