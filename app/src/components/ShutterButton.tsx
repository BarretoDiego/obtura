import React, { useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { triggerMechanicalHaptic } from '../../modules/obtura-system/src/index';
import { COLORS, TABULAR_NUMS } from '../theme/tokens';
import { KnurledShutterSvg } from './TactileMaterials';

interface ShutterButtonProps {
  onPress: () => void;
  isRawArmed: boolean;
  isDualCam: boolean;
  isAeb: boolean;
}

const SHUTTER_SIZE = 84;

export const ShutterButton: React.FC<ShutterButtonProps> = ({
  onPress,
  isRawArmed,
  isDualCam,
  isAeb,
}) => {
  const [pressed, setPressed] = useState(false);
  const pressAnim = useRef(new Animated.Value(0)).current;

  const ringColor = isDualCam
    ? COLORS.cyan
    : isRawArmed
      ? COLORS.crimson
      : COLORS.amber;

  const handlePressIn = () => {
    setPressed(true);
    triggerMechanicalHaptic('shutter_half');
    Animated.spring(pressAnim, {
      toValue: 1,
      tension: 320,
      friction: 22,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    setPressed(false);
    Animated.spring(pressAnim, {
      toValue: 0,
      tension: 260,
      friction: 18,
      useNativeDriver: true,
    }).start();
  };

  const scale = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.945],
  });
  const translateY = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1.5],
  });

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      accessibilityRole="button"
      accessibilityLabel="Disparar Obturador"
      style={styles.hitWrap}
    >
      <Animated.View
        style={[
          styles.animatedBody,
          {
            transform: [{ scale }, { translateY }],
          },
          Platform.OS === 'web'
            ? ({
                filter: `drop-shadow(0 6px 14px rgba(0,0,0,0.68)) drop-shadow(0 0 12px ${
                  isDualCam
                    ? 'rgba(56,189,248,0.22)'
                    : isRawArmed
                      ? 'rgba(229,72,77,0.26)'
                      : 'rgba(245,166,35,0.22)'
                })`,
              } as unknown as Record<string, unknown>)
            : undefined,
        ]}
      >
        <KnurledShutterSvg size={SHUTTER_SIZE} ringColor={ringColor} pressed={pressed} />
        {isAeb && (
          <View style={styles.aebBadge} pointerEvents="none">
            <Text style={styles.aebMicro}>AEB</Text>
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  hitWrap: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  animatedBody: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  aebBadge: {
    position: 'absolute',
    bottom: 13,
    backgroundColor: 'rgba(9,10,12,0.78)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderWidth: 0.75,
    borderColor: 'rgba(245,166,35,0.5)',
  },
  aebMicro: {
    fontSize: 7,
    fontWeight: '900',
    color: COLORS.amber,
    letterSpacing: 0.5,
    ...TABULAR_NUMS,
  },
});
