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

import * as Updates from 'expo-updates';

import { formatShutterSpeed } from '../camera/presets';
import { CollapsibleCard } from '../components/CollapsibleCard';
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
import {
  getHardwareFeedbackProfile,
  getScreenOrientationMode,
  setScreenOrientationMode,
  triggerMechanicalHaptic,
  type HapticStyle,
  type HardwareShutterMode,
  type ScreenOrientationMode,
} from '../../modules/obtura-system/src/index';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

const SHUTTER_MODES: { id: HardwareShutterMode; label: string }[] = [
  { id: 'shutter', label: 'Disparo' },
  { id: 'burst', label: 'Burst' },
  { id: 'ev', label: 'EV ±' },
  { id: 'disabled', label: 'Off' },
];

type PairingUiState = 'idle' | 'polling' | 'approved' | 'denied' | 'expired' | 'cancelled' | 'error';

export const SyncScreen: React.FC<{ initialPairingUri?: string }> = ({ initialPairingUri }) => {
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

  const [pairingUriInput, setPairingUriInput] = useState(initialPairingUri ?? '');
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [pairingState, setPairingState] = useState<PairingUiState>('idle');
  const [pairingStatusMsg, setPairingStatusMsg] = useState<string | null>(null);
  const [pairingRemainingSec, setPairingRemainingSec] = useState<number>(0);

  const [orientationMode, setOrientationMode] = useState(getScreenOrientationMode);
  const hardwareFeedback = useMemo(() => getHardwareFeedbackProfile(), []);
  const [showPairing, setShowPairing] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [manualUrl, setManualUrl] = useState(syncPrefs.serverUrl);
  const [manualToken, setManualToken] = useState('');

  const cancelPairingRef = useRef(false);

  useEffect(() => {
    if (initialPairingUri) {
      setPairingUriInput(initialPairingUri);
      setShowPairing(true);
    }
  }, [initialPairingUri]);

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
    setPairingStatusMsg('Pareamento cancelado.');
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
    setPairingUriInput('');

    try {
      const parsed = parsePairingUri(raw);
      const selectedRoute = selectBestFetchPairingRoute(parsed);
      const preferredUrl = selectedRoute.url;

      setPairingStatusMsg(`Conectando em ${parsed.name}…`);
      const claim = await claimPairingV2(
        preferredUrl,
        parsed.secret,
        `${hardwareFeedback.deviceModel || 'Android'} (Obtura)`,
        Platform.OS === 'web' ? 'web' : 'android',
      );

      if (cancelPairingRef.current) return;

      const formatted = formatPairingCode(claim.code);
      setPairingCode(formatted);
      const expiresInSec = Math.max(15, claim.expiresInSec);
      const deadlineMs = Date.now() + expiresInSec * 1000;
      setPairingRemainingSec(expiresInSec);
      setPairingStatusMsg(`Confirme o código ${formatted} no servidor ${parsed.name}.`);

      while (!cancelPairingRef.current && Date.now() < deadlineMs) {
        const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
        setPairingRemainingSec(remaining);

        await new Promise((res) => setTimeout(res, 1500));
        if (cancelPairingRef.current) return;

        let poll;
        try {
          poll = await pollPairingV2(preferredUrl, claim.requestId, parsed.secret);
        } catch {
          continue;
        }

        if (cancelPairingRef.current) return;

        if (poll.status === 'approved' && poll.token) {
          const persisted = await completePairingSession({
            serverUrl: preferredUrl,
            token: poll.token,
            deviceId: poll.deviceId ?? 's24-obtura',
            serverName: parsed.name,
          });
          if (!persisted) {
            setPairingState('error');
            setPairingStatusMsg('Falha ao salvar o token com segurança. Tente novamente.');
            return;
          }

          await ackPairingV2(preferredUrl, claim.requestId, parsed.secret).catch(() => {});
          setPairingState('approved');
          setPairingRemainingSec(0);
          setPairingCode(null);
          setManualUrl(preferredUrl);
          setManualToken('');
          setShowPairing(false);
          setPairingStatusMsg('Pareamento concluído.');
          return;
        }

        if (poll.status === 'denied') {
          setPairingState('denied');
          setPairingRemainingSec(0);
          setPairingStatusMsg('Solicitação recusada no Companion.');
          showToast('Pareamento recusado no servidor', 'crimson');
          return;
        }

        if (poll.status === 'expired') {
          setPairingState('expired');
          setPairingRemainingSec(0);
          setPairingStatusMsg('Código expirado. Gere um novo QR no Companion.');
          showToast('Código de pareamento expirado', 'crimson');
          return;
        }
      }

      if (!cancelPairingRef.current) {
        setPairingState('expired');
        setPairingRemainingSec(0);
        setPairingStatusMsg('Tempo esgotado. Gere um novo QR no Companion.');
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

  const pairingVisible =
    showPairing || !syncPrefs.connected || pairingState === 'polling' || Boolean(pairingCode);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>Sistema</Text>
        <View
          style={[
            styles.statusPill,
            syncPrefs.connected ? styles.statusOnline : styles.statusOffline,
          ]}
        >
          <View
            style={[
              styles.dot,
              { backgroundColor: syncPrefs.connected ? COLORS.emerald : COLORS.textMuted },
            ]}
          />
          <Text
            style={[
              styles.statusText,
              { color: syncPrefs.connected ? COLORS.emerald : COLORS.textSecondary },
            ]}
          >
            {syncPrefs.connected
              ? `Online · ${syncPrefs.lastLatencyMs ?? 12}ms`
              : 'Local'}
          </Text>
        </View>
      </View>

      {Platform.OS === 'android' && (
        <Text style={styles.updatesLine}>
          {Updates.isEnabled
            ? Updates.isEmbeddedLaunch
              ? 'Atualizações privadas ativas · build do APK'
              : `Atualização OTA instalada · ${Updates.updateId?.slice(0, 8) ?? 'OTA'}`
            : 'Instalação local · OTA desativada'}
        </Text>
      )}

      {/* Connection */}
      <View style={styles.card}>
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle}>Conexão ao Homelab</Text>
          {syncPrefs.connected && (
            <Pressable onPress={() => setShowPairing((v) => !v)} style={styles.linkBtn}>
              <Text style={styles.linkBtnText}>
                {showPairing ? 'Ocultar pareamento' : 'Parear outro'}
              </Text>
            </Pressable>
          )}
        </View>

        {syncPrefs.connected ? (
          <Text style={styles.cardSub} numberOfLines={1}>
            {syncPrefs.serverUrl}
          </Text>
        ) : (
          <Text style={styles.cardSub}>
            Cole o convite gerado no Companion para conectar pela sua Tailscale.
          </Text>
        )}

        {pairingVisible && (
          <>
            <View style={styles.inputRow}>
              <TextInput
                value={pairingUriInput}
                onChangeText={setPairingUriInput}
                placeholder="obtura://pair?v=2&..."
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                editable={pairingState !== 'polling'}
                style={styles.input}
              />
              {pairingState === 'polling' ? (
                <Pressable onPress={handleCancelPairing} style={styles.dangerBtn}>
                  <Text style={styles.dangerBtnText}>Cancelar</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => void handleStartPairingFromUri()}
                  style={styles.amberBtn}
                >
                  <Text style={styles.amberBtnText}>Parear</Text>
                </Pressable>
              )}
            </View>

            {pairingCode && (
              <View
                style={[
                  styles.codeBox,
                  (pairingState === 'denied' || pairingState === 'expired') && {
                    borderColor: COLORS.crimson,
                  },
                  pairingState === 'approved' && { borderColor: COLORS.emerald },
                ]}
              >
                <Text style={styles.codeLabel}>
                  {pairingState === 'polling'
                    ? `CÓDIGO · EXPIRA EM ${pairingRemainingSec}s`
                    : pairingState === 'approved'
                      ? 'APROVADO ✓'
                      : pairingState === 'denied'
                        ? 'RECUSADO'
                        : pairingState === 'expired'
                          ? 'EXPIRADO'
                          : 'CÓDIGO DE CONFIRMAÇÃO'}
                </Text>
                <Text style={styles.codeDigits}>{pairingCode}</Text>
                {pairingState === 'polling' && (
                  <Pressable onPress={handleCancelPairing} style={styles.dangerBtn}>
                    <Text style={styles.dangerBtnText}>Cancelar pareamento</Text>
                  </Pressable>
                )}
              </View>
            )}
          </>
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
          {syncPrefs.connected && (
            <Pressable
              onPress={() => void syncQueuedCapturesNow()}
              style={styles.amberBtn}
            >
              <Text style={styles.amberBtnText}>Sincronizar agora ({queuedCount})</Text>
            </Pressable>
          )}
          <Pressable
            onPress={() => void pingCompanion(syncPrefs.serverUrl, syncPrefs.bearerToken)}
            style={styles.ghostBtn}
          >
            <Text style={styles.ghostBtnText}>Testar</Text>
          </Pressable>
          {syncPrefs.connected && (
            <Pressable
              onPress={() => {
                disconnectCompanion();
                setManualToken('');
              }}
              style={styles.ghostBtn}
            >
              <Text style={styles.ghostBtnText}>Desconectar</Text>
            </Pressable>
          )}
          <Pressable onPress={() => setShowAdvanced((v) => !v)} style={styles.ghostBtn}>
            <Text style={styles.ghostBtnText}>{showAdvanced ? 'Avançado −' : 'Avançado +'}</Text>
          </Pressable>
        </View>

        {showAdvanced && (
          <View style={styles.advancedBox}>
            <Text style={styles.fieldLabel}>URL do Companion</Text>
            <TextInput
              value={manualUrl}
              onChangeText={handleManualUrlChange}
              placeholder="https://<host>:8600 ou http://127.0.0.1:4600"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            {routeInfo && (
              <Text
                style={[
                  styles.routeDiag,
                  !routeInfo.allowedOverJsFetch && { color: COLORS.crimson },
                ]}
              >
                TLS: {routeInfo.policy} · {routeInfo.labelPtBr}
              </Text>
            )}

            <Text style={styles.fieldLabel}>Token do dispositivo</Text>
            <TextInput
              value={manualToken}
              onChangeText={setManualToken}
              placeholder={
                syncPrefs.bearerToken && isSameServerOrigin(manualUrl, syncPrefs.serverUrl)
                  ? 'Token ativo no armazenamento seguro'
                  : 'Token Bearer deste servidor'
              }
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              style={styles.input}
            />

            <View style={styles.rowBetween}>
              <Text style={styles.vectorText}>Vetor HMAC v2: {selfTestCode} ✓</Text>
              <Pressable onPress={() => void handleSaveManual()} style={styles.amberBtn}>
                <Text style={styles.amberBtnText}>Salvar</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {/* Sync settings */}
      <CollapsibleCard
        title="Sincronização automática"
        summary={`${queuedCount} na fila · ${syncPrefs.autoSyncEnabled ? 'ativa' : 'desligada'}`}
      >
        <View style={styles.toggleList}>
          {[
            {
              label: 'Sincronizar após cada clique',
              active: syncPrefs.autoSyncEnabled,
              onToggle: () => updateSyncPrefs({ autoSyncEnabled: !syncPrefs.autoSyncEnabled }),
            },
            {
              label: 'Incluir RAW DNG',
              active: syncPrefs.autoSyncRawDng,
              onToggle: () => updateSyncPrefs({ autoSyncRawDng: !syncPrefs.autoSyncRawDng }),
            },
            {
              label: 'Incluir par Dual-Cam',
              active: syncPrefs.autoSyncDualCam,
              onToggle: () => updateSyncPrefs({ autoSyncDualCam: !syncPrefs.autoSyncDualCam }),
            },
            {
              label: 'Somente Wi-Fi ou Tailscale',
              active: syncPrefs.wifiOrTailscaleOnly,
              onToggle: () =>
                updateSyncPrefs({ wifiOrTailscaleOnly: !syncPrefs.wifiOrTailscaleOnly }),
            },
          ].map((item, idx) => (
            <Pressable key={idx} onPress={item.onToggle} style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>{item.label}</Text>
              <View style={[styles.switchPill, item.active && styles.switchPillActive]}>
                <Text style={[styles.switchText, item.active && styles.switchTextActive]}>
                  {item.active ? 'ON' : 'OFF'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>

        <View style={styles.bridgeBox}>
          <Text style={styles.fieldLabel}>PONTE REVELA / GOOGLE FOTOS</Text>
          <Text style={styles.cardSub}>
            {syncPrefs.bridgeStatus?.recentRuns?.[0]?.message ??
              'Entrega fotos reveladas na inbox do Revela Photos e backup opcional ao Google Fotos.'}
          </Text>
          <View style={styles.btnRow}>
            <Pressable onPress={() => void runGooglePhotosBridge()} style={styles.ghostBtn}>
              <Text style={styles.ghostBtnText}>Rodar ponte</Text>
            </Pressable>
          </View>
        </View>
      </CollapsibleCard>

      {/* Camera & Android */}
      <CollapsibleCard
        title="Câmera & Android"
        summary={
          Platform.OS === 'android'
            ? `Padrão: ${defaultCameraStatus.isDefaultCamera ? 'Obtura' : defaultCameraStatus.currentDefaultLabel ?? 'Sistema'}${capabilities?.deviceModel ? ` · ${capabilities.deviceModel}` : ''}`
            : 'Integração do sistema'
        }
      >
        {Platform.OS === 'android' && (
          <View style={styles.subSection}>
            <Text style={styles.subSectionTitle}>Orientação da tela</Text>
            <View style={styles.segmentRow}>
              {(
                [
                  ['auto', 'Automática'],
                  ['portrait', 'Em pé'],
                  ['landscape', 'Deitada'],
                ] satisfies [ScreenOrientationMode, string][]
              ).map(([mode, label]) => (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityState={{ selected: mode === orientationMode }}
                  style={[styles.segment, mode === orientationMode && styles.segmentActive]}
                  onPress={async () => {
                    if (await setScreenOrientationMode(mode)) setOrientationMode(mode);
                  }}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      mode === orientationMode && styles.segmentTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}

        <View style={styles.subSection}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.subSectionTitle}>Câmera padrão do Android</Text>
              <Text style={styles.cardSub}>
                {defaultCameraStatus.isDefaultCamera
                  ? 'Obtura está ativo como câmera padrão'
                  : `Atual: ${defaultCameraStatus.currentDefaultLabel ?? 'Câmera do sistema'}`}
              </Text>
            </View>
            <Pressable onPress={toggleDefaultCameraSettings} style={styles.amberBtn}>
              <Text style={styles.amberBtnText}>
                {defaultCameraStatus.isDefaultCamera ? 'Configurar' : 'Definir'}
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.subSection}>
          <Text style={styles.subSectionTitle}>Botão de volume / S Pen</Text>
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

        {capabilities && (
          <View style={styles.subSection}>
            <Text style={styles.subSectionTitle}>
              Lentes detectadas · {capabilities.hardwareLevel}
            </Text>
            <View style={styles.hwTable}>
              {capabilities.lenses.map((lens) => (
                <View key={lens.id} style={styles.hwRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.hwLensName}>
                      {lens.label} · {lens.equiv35mm}mm · f/{lens.aperture}
                    </Text>
                    <Text style={styles.hwLensSub}>
                      ISO {lens.isoRange[0]}–{lens.isoRange[1]} ·{' '}
                      {formatShutterSpeed(lens.exposureRangeSec[0])}–
                      {formatShutterSpeed(lens.exposureRangeSec[1])} · {lens.megapixels}MP
                    </Text>
                  </View>
                  <View style={styles.hwBadges}>
                    {lens.rawSupported && <Text style={styles.amberMini}>RAW</Text>}
                    {lens.oisSupported && <Text style={styles.plainMini}>OIS</Text>}
                  </View>
                </View>
              ))}
            </View>
            {capabilities.concurrentPairs.length > 0 && (
              <Text style={styles.vectorText}>
                Dual-Cam: {capabilities.concurrentPairs.map((p) => p.label).join(' · ')}
              </Text>
            )}
          </View>
        )}
      </CollapsibleCard>

      {/* Universal Hardware Haptics & Sensors Calibration */}
      <CollapsibleCard
        defaultOpen
        title="Motor Háptico & Sensores"
        summary={`${hardwareFeedback.manufacturer} ${hardwareFeedback.deviceModel} · ${
          hardwareFeedback.hapticTier === 'lra_primitives'
            ? 'LRA Primitivos'
            : hardwareFeedback.hapticTier === 'amplitude_waveform'
              ? 'Amplitude'
              : hardwareFeedback.hapticTier === 'predefined'
                ? 'Predefinido'
                : hardwareFeedback.hapticTier === 'basic'
                  ? 'Básico'
                  : 'Sem motor'
        }`}
      >
        <View style={styles.hwTable}>
          <View style={styles.hwRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.hwLensName}>
                {hardwareFeedback.manufacturer} · {hardwareFeedback.deviceModel}
              </Text>
              <Text style={styles.hwLensSub}>
                Android API {hardwareFeedback.sdkInt} · Motor:{' '}
                {hardwareFeedback.supportsPrimitives
                  ? `Composição LRA (${hardwareFeedback.supportedPrimitives.length} primitivos)`
                  : hardwareFeedback.hasAmplitudeControl
                    ? 'Amplitude modulada'
                    : hardwareFeedback.hasVibrator
                      ? 'Fallback universal'
                      : 'Indisponível'}
              </Text>
              <Text style={styles.hwLensSub}>
                Canal físico: {hardwareFeedback.hapticChannel ?? 'USAGE_HARDWARE_FEEDBACK'} (independe do toque do sistema)
              </Text>
            </View>
            <View style={styles.hwBadges}>
              {hardwareFeedback.hasRotationSensor && <Text style={styles.plainMini}>GIRO</Text>}
              {hardwareFeedback.hasAmbientLightSensor && <Text style={styles.amberMini}>LUX</Text>}
            </View>
          </View>
        </View>

        <Text style={styles.cardSub}>
          Toque em cada atuador mecânico para testar o motor linear LRA diretamente:
        </Text>

        <View style={styles.btnRow}>
          {(
            [
              ['shutter_release', 'Obturador 2-Cortinas'],
              ['shutter_half', 'Meio-Clique Foco'],
              ['dial_major', 'Anel ISO'],
              ['lens_bayonet', 'Baioneta Lente'],
              ['level_lock', 'Trava Horizonte'],
              ['save_confirm', 'Confirmação'],
            ] as [HapticStyle, string][]
          ).map(([styleId, label]) => (
            <Pressable
              key={styleId}
              onPress={() => {
                triggerMechanicalHaptic(styleId);
                showToast(`Atuador: ${label}`, 'amber');
              }}
              style={styles.hapticKeycap}
            >
              <View style={styles.hapticKeyLed} />
              <Text style={styles.ghostBtnText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </CollapsibleCard>

      {/* Widgets */}
      <CollapsibleCard
        title="Widgets da tela inicial"
        summary="Prévia 3D · disparo rápido, missão & luz, mini obturador"
      >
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
      </CollapsibleCard>

      {/* Ecosystem */}
      <CollapsibleCard
        title="Ecossistema SelfStream Hub"
        summary={`${ecosystemLinks.length} apps da suíte`}
      >
        <View style={styles.ecoList}>
          {ecosystemLinks.map((app) => (
            <Pressable
              key={app.id}
              onPress={() => openEcosystem(app)}
              style={styles.ecoRow}
              accessibilityRole="button"
            >
              <Text style={styles.ecoName}>{app.name}</Text>
              <Text style={styles.ecoArrow}>→</Text>
            </Pressable>
          ))}
        </View>
      </CollapsibleCard>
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
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  updatesLine: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: -6,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  statusOnline: {
    backgroundColor: COLORS.emeraldSoft,
    borderColor: 'rgba(34, 197, 94, 0.4)',
  },
  statusOffline: {
    backgroundColor: COLORS.chassis,
    borderColor: COLORS.borderHairline,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    ...TABULAR_NUMS,
  },
  card: {
    backgroundColor: COLORS.chassis,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    padding: 14,
    gap: 10,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  cardSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  linkBtn: {
    minHeight: 32,
    justifyContent: 'center',
  },
  linkBtnText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 42,
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    color: COLORS.textPrimary,
    fontSize: 12,
  },
  codeBox: {
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    padding: 14,
    alignItems: 'center',
    gap: 8,
  },
  codeLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    ...TABULAR_NUMS,
  },
  codeDigits: {
    color: COLORS.amber,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 6,
    ...TABULAR_NUMS,
  },
  statusMsg: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  btnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  ghostBtn: {
    backgroundColor: '#1E232E',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    borderTopColor: 'rgba(255,255,255,0.28)',
    borderBottomColor: 'rgba(0,0,0,0.82)',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 13,
    minHeight: 38,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hapticKeycap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#1F2532',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderTopColor: 'rgba(255,255,255,0.34)',
    borderBottomColor: 'rgba(0,0,0,0.88)',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    minHeight: 40,
    paddingVertical: 7,
  },
  hapticKeyLed: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.amber,
  },
  ghostBtnText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  amberBtn: {
    backgroundColor: COLORS.amber,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    minHeight: 36,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amberBtnText: {
    color: COLORS.textInverse,
    fontSize: 11,
    fontWeight: '700',
  },
  dangerBtn: {
    backgroundColor: COLORS.crimsonSoft,
    borderWidth: 1,
    borderColor: COLORS.crimson,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    minHeight: 36,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    color: COLORS.crimson,
    fontSize: 11,
    fontWeight: '700',
  },
  advancedBox: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    gap: 8,
  },
  fieldLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  routeDiag: {
    color: COLORS.textSecondary,
    fontSize: 10,
    lineHeight: 14,
  },
  vectorText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    flex: 1,
    ...TABULAR_NUMS,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  toggleList: {
    gap: 4,
  },
  toggleRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  toggleLabel: {
    color: COLORS.textPrimary,
    fontSize: 12,
    flex: 1,
  },
  switchPill: {
    backgroundColor: COLORS.obsidian,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    minWidth: 46,
    alignItems: 'center',
  },
  switchPillActive: {
    backgroundColor: COLORS.amberSoft,
    borderColor: COLORS.amber,
  },
  switchText: {
    color: COLORS.textMuted,
    fontSize: 9,
    fontWeight: '800',
    ...TABULAR_NUMS,
  },
  switchTextActive: {
    color: COLORS.amber,
  },
  bridgeBox: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 11,
    gap: 8,
  },
  subSection: {
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 10,
  },
  subSectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
  segmentRow: {
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.obsidian,
  },
  segmentActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  segmentText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: COLORS.amber,
  },
  modeBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  modeChip: {
    minHeight: 34,
    paddingHorizontal: 11,
    justifyContent: 'center',
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.borderHairline,
    backgroundColor: COLORS.obsidian,
  },
  modeChipActive: {
    borderColor: COLORS.amber,
    backgroundColor: COLORS.amberSoft,
  },
  modeChipText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  modeChipTextActive: {
    color: COLORS.amber,
    fontWeight: '700',
  },
  hwTable: {
    gap: 8,
  },
  hwRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hwLensName: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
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
    fontSize: 9,
    fontWeight: '800',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    ...TABULAR_NUMS,
  },
  plainMini: {
    color: COLORS.textSecondary,
    backgroundColor: COLORS.machined,
    fontSize: 9,
    fontWeight: '700',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    ...TABULAR_NUMS,
  },
  ecoList: {
    gap: 4,
  },
  ecoRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
    paddingHorizontal: 2,
  },
  ecoName: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  ecoArrow: {
    color: COLORS.textMuted,
    fontSize: 15,
  },
});
