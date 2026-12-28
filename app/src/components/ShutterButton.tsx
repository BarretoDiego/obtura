import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { COLORS, TABULAR_NUMS } from '../theme/tokens';

interface ShutterButtonProps {
  onPress: () => void;
  isRawArmed: boolean;
  isDualCam: boolean;
  isAeb: boolean;
}

export const ShutterButton: React.FC<ShutterButtonProps> = ({
  onPress,
  isRawArmed,
  isDualCam,
  isAeb,
}) => {
  const [pressed, setPressed] = useState(false);

  const ringColor = isDualCam
    ? COLORS.cyan
    : isRawArmed
      ? COLORS.crimson
      : COLORS.amber;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      accessibilityRole="button"
      accessibilityLabel="Disparar Obturador"
      style={[
        styles.outerBezel,
        {
          borderColor: ringColor,
          transform: [{ scale: pressed ? 0.93 : 1 }],
        },
        Platform.OS === 'web'
          ? ({
              boxShadow: `0 0 22px ${isDualCam ? 'rgba(56,189,248,0.28)' : isRawArmed ? 'rgba(229,72,77,0.34)' : 'rgba(245,166,35,0.28)'}, inset 0 2px 4px rgba(255,255,255,0.16)`,
            } as unknown as Record<string, unknown>)
          : undefined,
      ]}
    >
      <View style={styles.machinedGroove}>
        <View
          style={[
            styles.innerCap,
            pressed && styles.innerCapPressed,
            Platform.OS === 'web'
              ? ({
                  backgroundImage:
                    'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #D9DDE4 52%, #8F96A3 100%)',
                } as unknown as Record<string, unknown>)
              : undefined,
          ]}
        >
          <View style={[styles.leicaDot, { backgroundColor: ringColor }]} />
          {isAeb && <Text style={styles.aebMicro}>AEB</Text>}
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  outerBezel: {
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 2.5,
    backgroundColor: '#13161D',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  machinedGroove: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#0A0B0E',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerCap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E5E7EB',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.8)',
  },
  innerCapPressed: {
    backgroundColor: '#C9CED6',
  },
  leicaDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: 'rgba(9,10,12,0.28)',
  },
  aebMicro: {
    marginTop: 1,
    fontSize: 7,
    fontWeight: '900',
    color: COLORS.textInverse,
    ...TABULAR_NUMS,
  },
});
