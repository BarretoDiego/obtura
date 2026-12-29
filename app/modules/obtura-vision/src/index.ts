import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type PortraitPreview = {
  status: 'ready';
  uri: string;
  width: number;
  height: number;
  elapsedMs: number;
};

type PortraitResult = PortraitPreview | { status: 'no_subject' };

type ObturaVisionModule = {
  improvePortrait(uri: string): Promise<PortraitResult>;
  savePortraitCopy(uri: string): Promise<string>;
  discardPortraitPreview(uri: string): Promise<boolean>;
};

export const obturaVision = Platform.OS === 'android'
  ? requireOptionalNativeModule<ObturaVisionModule>('ObturaVision')
  : null;
