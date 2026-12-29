import React, { useCallback, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';

import { triggerMechanicalHaptic } from '../../modules/obtura-system/src/index';
import { COLORS } from '../theme/tokens';
import { KnurledSliderKnobSvg } from './TactileMaterials';

interface TouchSliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  accessibilityLabel: string;
  accessibilityValueText: string;
  onChange: (nextValue: number) => void;
  onStart?: () => void;
}

/**
 * Machined tactile horizontal slider for Android touchscreens & Web.
 * Emits calibrated hardware haptic detents as you drag across stops:
 *  - `dial_tick` on each discrete step
 *  - `dial_major` when snapping across the neutral zero detent
 *  - `dial_limit` when hitting min/max physical end-stops
 */
export const TouchSlider: React.FC<TouchSliderProps> = ({
  value,
  min,
  max,
  step,
  accessibilityLabel,
  accessibilityValueText,
  onChange,
  onStart,
}) => {
  const [trackWidth, setTrackWidth] = useState(0);
  const [dragging, setDragging] = useState(false);
  const trackWidthRef = useRef(0);
  const trackPageXRef = useRef(0);
  const trackViewRef = useRef<View>(null);
  const lastEmittedRef = useRef<number>(value);
  const lastHapticMsRef = useRef<number>(0);

  const span = Math.max(1e-6, max - min);
  const clamped = Math.max(min, Math.min(max, value));
  const pct = ((clamped - min) / span) * 100;
  const hasZeroCenter = min < 0 && max > 0;
  const zeroPct = hasZeroCenter ? ((0 - min) / span) * 100 : 0;

  const snapValue = useCallback(
    (raw: number) => {
      const snapped = Math.round((raw - min) / step) * step + min;
      const decimals = step < 1 ? 2 : 0;
      const bounded = Math.max(min, Math.min(max, snapped));
      return Number(bounded.toFixed(decimals));
    },
    [min, max, step],
  );

  const emitWithHaptic = useCallback(
    (nextVal: number) => {
      if (nextVal === lastEmittedRef.current) return;
      const prevVal = lastEmittedRef.current;
      lastEmittedRef.current = nextVal;

      const now = Date.now();
      const crossedZero =
        hasZeroCenter &&
        (Math.abs(nextVal) < 1e-6 || (prevVal < 0 && nextVal > 0) || (prevVal > 0 && nextVal < 0));
      const hitLimit =
        Math.abs(nextVal - min) < 1e-6 || Math.abs(nextVal - max) < 1e-6;

      if (hitLimit) {
        lastHapticMsRef.current = now;
        triggerMechanicalHaptic('dial_limit');
      } else if (crossedZero) {
        lastHapticMsRef.current = now;
        triggerMechanicalHaptic('dial_major');
      } else if (now - lastHapticMsRef.current >= 22) {
        lastHapticMsRef.current = now;
        triggerMechanicalHaptic('dial_tick');
      }

      onChange(nextVal);
    },
    [hasZeroCenter, min, max, onChange],
  );

  const updateFromPageX = useCallback(
    (pageX: number, fallbackLocationX: number) => {
      const width = trackWidthRef.current;
      if (width <= 0) return;
      const relX =
        trackPageXRef.current > 0 ? pageX - trackPageXRef.current : fallbackLocationX;
      const ratio = Math.max(0, Math.min(1, relX / width));
      emitWithHaptic(snapValue(min + ratio * span));
    },
    [min, span, emitWithHaptic, snapValue],
  );

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    trackWidthRef.current = w;
    setTrackWidth(w);
    trackViewRef.current?.measureInWindow((x) => {
      if (typeof x === 'number' && !Number.isNaN(x)) {
        trackPageXRef.current = x;
      }
    });
  };

  const handleGrant = (e: GestureResponderEvent) => {
    setDragging(true);
    lastEmittedRef.current = clamped;
    onStart?.();
    const { pageX, locationX } = e.nativeEvent;
    trackViewRef.current?.measureInWindow((x) => {
      if (typeof x === 'number' && !Number.isNaN(x)) {
        trackPageXRef.current = x;
      }
      updateFromPageX(pageX, locationX);
    });
  };

  const handleMove = (e: GestureResponderEvent) => {
    updateFromPageX(e.nativeEvent.pageX, e.nativeEvent.locationX);
  };

  const handleRelease = () => {
    setDragging(false);
  };

  if (Platform.OS === 'web') {
    return React.createElement('input', {
      type: 'range',
      min,
      max,
      step,
      value: clamped,
      'aria-label': accessibilityLabel,
      onChange: (e: { target: { value: string } }) => {
        onStart?.();
        emitWithHaptic(snapValue(Number(e.target.value)));
      },
      style: {
        width: '100%',
        accentColor: COLORS.amber,
        cursor: 'pointer',
      },
    });
  }

  const fillLeftPct = hasZeroCenter ? Math.min(zeroPct, pct) : 0;
  const fillWidthPct = hasZeroCenter ? Math.abs(pct - zeroPct) : pct;

  return (
    <View
      ref={trackViewRef}
      onLayout={handleLayout}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={handleGrant}
      onResponderMove={handleMove}
      onResponderRelease={handleRelease}
      onResponderTerminate={handleRelease}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      // Fabric expects integers in the numeric range. Announce the actual adjustment
      // separately so a value such as 0.1 EV retains its meaning in TalkBack.
      accessibilityValue={{ min: 0, max: 100, now: Math.round(pct), text: accessibilityValueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName !== 'increment' && actionName !== 'decrement') return;
        onStart?.();
        lastEmittedRef.current = clamped;
        emitWithHaptic(snapValue(clamped + (actionName === 'increment' ? step : -step)));
      }}
      style={styles.touchArea}
    >
      {/* Recessed anodized metallic groove */}
      <View style={styles.trackBg}>
        {hasZeroCenter && (
          <View style={[styles.zeroTick, { left: `${zeroPct}%` }]} />
        )}
        <View
          style={[
            styles.trackFill,
            {
              left: `${fillLeftPct}%`,
              width: `${fillWidthPct}%`,
            },
          ]}
        />
      </View>
      {trackWidth > 0 && (
        <View
          pointerEvents="none"
          style={[
            styles.thumbWrap,
            {
              left: Math.max(0, Math.min(trackWidth - 22, (pct / 100) * trackWidth - 11)),
            },
          ]}
        >
          <KnurledSliderKnobSvg active={dragging} />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  touchArea: {
    height: 36,
    justifyContent: 'center',
    position: 'relative',
  },
  trackBg: {
    height: 7,
    borderRadius: 99,
    backgroundColor: '#07080B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    borderTopColor: 'rgba(0,0,0,0.88)',
    overflow: 'hidden',
    position: 'relative',
  },
  zeroTick: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: 'rgba(255,255,255,0.52)',
    zIndex: 2,
  },
  trackFill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    backgroundColor: COLORS.amber,
    borderRadius: 99,
  },
  thumbWrap: {
    position: 'absolute',
    width: 22,
    height: 22,
    top: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
