import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { triggerMechanicalHaptic } from '../../modules/obtura-system/src/index';
import { COLORS, RADIUS } from '../theme/tokens';
import { MachinedChassisBackdrop } from './TactileMaterials';

type Props = {
  title: string;
  summary?: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Machined anodized hardware module card with progressive disclosure & tactile detent click.
 */
export const CollapsibleCard: React.FC<Props> = ({
  title,
  summary,
  children,
  defaultOpen = false,
  open,
  onOpenChange,
  style,
  contentStyle,
  testID,
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const expanded = open ?? internalOpen;

  const toggle = () => {
    triggerMechanicalHaptic('dial_tick');
    const next = !expanded;
    if (open === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  return (
    <View style={[styles.card, expanded && styles.cardExpanded, style]} testID={testID}>
      <MachinedChassisBackdrop variant="card" topHighlight />
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.header}
      >
        <View style={[styles.statusLed, expanded && styles.statusLedActive]} />
        <View style={styles.headerText}>
          <Text style={styles.title}>{title}</Text>
          {summary ? (
            <Text style={styles.summary} numberOfLines={2}>
              {summary}
            </Text>
          ) : null}
        </View>
        <View style={[styles.chevronWell, expanded && styles.chevronWellActive]}>
          <Text style={[styles.indicator, expanded && styles.indicatorActive]}>
            {expanded ? '−' : '+'}
          </Text>
        </View>
      </Pressable>
      {expanded ? <View style={[styles.body, contentStyle]}>{children}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#13161E',
    borderColor: 'rgba(255,255,255,0.13)',
    borderTopColor: 'rgba(255,255,255,0.22)',
    borderBottomColor: 'rgba(0,0,0,0.8)',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  cardExpanded: {
    borderColor: 'rgba(245,166,35,0.34)',
    borderTopColor: 'rgba(255,255,255,0.24)',
  },
  header: {
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusLed: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 0.75,
    borderColor: 'rgba(0,0,0,0.65)',
  },
  statusLedActive: {
    backgroundColor: COLORS.amber,
    borderColor: 'rgba(245,166,35,0.6)',
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  summary: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  chevronWell: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#0A0C10',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderTopColor: 'rgba(0,0,0,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevronWellActive: {
    borderColor: COLORS.borderBrass,
    backgroundColor: 'rgba(245,166,35,0.12)',
  },
  indicator: {
    color: COLORS.textSecondary,
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 18,
  },
  indicatorActive: {
    color: COLORS.amber,
  },
  body: {
    backgroundColor: 'rgba(7,8,11,0.46)',
    borderTopColor: 'rgba(255,255,255,0.08)',
    borderTopWidth: 1,
    paddingHorizontal: 14,
    paddingBottom: 14,
    paddingTop: 12,
    gap: 10,
  },
});
