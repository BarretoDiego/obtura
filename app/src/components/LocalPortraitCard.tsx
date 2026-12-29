import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { obturaVision, type PortraitPreview } from '../../modules/obtura-vision/src';
import { COLORS, RADIUS, TABULAR_NUMS } from '../theme/tokens';

type Props = {
  photoUri: string;
};

export function LocalPortraitCard({ photoUri }: Props) {
  const [preview, setPreview] = useState<PortraitPreview>();
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [working, setWorking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState('');
  const active = useRef(false);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => () => {
    if (preview) void obturaVision?.discardPortraitPreview(preview.uri).catch(() => {});
  }, [preview]);

  if (!obturaVision) return null;
  const vision = obturaVision;

  async function develop() {
    setWorking(true);
    setNotice('');
    try {
      const result = await vision.improvePortrait(photoUri);
      if (result.status === 'no_subject') {
        if (active.current) setNotice('Não foi possível distinguir uma pessoa nesta foto.');
        return;
      }
      if (!active.current) {
        await vision.discardPortraitPreview(result.uri);
        return;
      }
      setPreview(result);
    } catch {
      if (active.current) {
        setNotice('O tratamento local falhou. Confirme que a foto está disponível no Rolo e tente de novo.');
      }
    } finally {
      if (active.current) setWorking(false);
    }
  }

  async function saveCopy() {
    if (!preview || saved) return;
    setSaving(true);
    setNotice('');
    try {
      await vision.savePortraitCopy(preview.uri);
      if (active.current) {
        setSaved(true);
        setNotice('Cópia JPEG salva na pasta Obtura da galeria.');
      }
    } catch {
      if (active.current) setNotice('A galeria não aceitou a cópia. Tente salvar novamente.');
    } finally {
      if (active.current) setSaving(false);
    }
  }

  return (
    <View style={styles.card}>
      {preview ? (
        <>
          <Image
            accessibilityLabel={compareOriginal ? 'Foto original' : 'Retrato tratado'}
            source={{ uri: compareOriginal ? photoUri : preview.uri }}
            resizeMode="contain"
            style={[styles.image, { aspectRatio: preview.width / preview.height }]}
          />
          <Text style={styles.details}>
            {compareOriginal ? 'ORIGINAL' : 'RETRATO TRATADO'} · {preview.width} × {preview.height} · {preview.elapsedMs} ms
          </Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: compareOriginal }}
              style={styles.button}
              onPress={() => setCompareOriginal((original) => !original)}
            >
              <Text style={styles.buttonText}>{compareOriginal ? 'Ver tratamento' : 'Ver original'}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: saving || saved, busy: saving }}
              disabled={saving || saved}
              style={[styles.button, styles.primary, (saving || saved) && styles.disabled]}
              onPress={() => void saveCopy()}
            >
              <Text style={styles.buttonText}>{saving ? 'Salvando…' : saved ? 'Cópia salva' : 'Salvar cópia JPEG'}</Text>
            </Pressable>
          </View>
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: working, busy: working }}
          disabled={working}
          style={[styles.button, styles.primary, working && styles.disabled]}
          onPress={() => void develop()}
        >
          {working && <ActivityIndicator size="small" color={COLORS.amber} />}
          <Text style={styles.buttonText}>{working ? 'Tratando retrato…' : 'Melhorar retrato'}</Text>
        </Pressable>
      )}
      {!!notice && <Text accessibilityLiveRegion="polite" style={styles.summary}>{notice}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
  },
  summary: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 18 },
  details: { ...TABULAR_NUMS, color: COLORS.textSecondary, fontSize: 11 },
  image: {
    backgroundColor: COLORS.obsidian,
    borderRadius: RADIUS.sm,
    width: '100%',
    maxHeight: 380,
  },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surface,
  },
  primary: { backgroundColor: COLORS.amberSoft, borderColor: COLORS.borderBrass },
  disabled: { opacity: 0.55 },
  buttonText: { color: COLORS.textPrimary, fontSize: 13, fontWeight: '600' },
});
