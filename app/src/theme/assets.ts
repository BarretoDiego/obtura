import type { ImageSourcePropType } from 'react-native';

export const BRAND_ICON: ImageSourcePropType = require('../../assets/brand/icon.png');

export const SCENE_IMAGES: Record<string, ImageSourcePropType> = {
  'paulista-neon': require('../../assets/scenes/paulista-neon.jpg'),
  'minhocao-sunset': require('../../assets/scenes/minhocao-sunset.jpg'),
  'centro-shadows': require('../../assets/scenes/centro-shadows.jpg'),
  'liberdade-blue': require('../../assets/scenes/liberdade-blue.jpg'),
  'serra-trilha': require('../../assets/scenes/serra-trilha.jpg'),
  'praia-entardecer': require('../../assets/scenes/praia-entardecer.jpg'),
};

export function getSceneImage(sceneId?: string): ImageSourcePropType {
  if (sceneId && SCENE_IMAGES[sceneId]) {
    return SCENE_IMAGES[sceneId];
  }
  return SCENE_IMAGES['paulista-neon'];
}
