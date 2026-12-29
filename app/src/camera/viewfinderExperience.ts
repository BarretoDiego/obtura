import type { ManualCameraSettings } from './presets.ts';
import type { ActiveDial } from '../state/types.ts';

export const VIEWFINDER_LEVELS = [
  {
    id: 'essential',
    label: 'Simples',
    description: 'Enquadre, toque para focar e dispare.',
  },
  {
    id: 'guided',
    label: 'Guiado',
    description: 'Ajuste brilho, tom e composição.',
  },
  {
    id: 'pro',
    label: 'Pro',
    description: 'Controle manual de ISO, obturador, foco e RAW.',
  },
] as const;

export type ViewfinderLevel = (typeof VIEWFINDER_LEVELS)[number]['id'];

export function parseViewfinderLevel(value: string | null): ViewfinderLevel {
  return value === 'guided' || value === 'pro' ? value : 'essential';
}

export function canAdjustDial(level: ViewfinderLevel, dial: Exclude<ActiveDial, null>): boolean {
  return level === 'pro' || (level === 'guided' && (dial === 'ev' || dial === 'wb'));
}

export function hasCaptureOverrides(settings: ManualCameraSettings): boolean {
  return settings.iso !== 'auto'
    || settings.shutterSpeedSec !== 'auto'
    || settings.focusDistanceMeters !== 'auto'
    || settings.whiteBalanceKelvin !== 'auto'
    || settings.whiteBalanceTint !== 0
    || settings.evCompensation !== 0
    || settings.dualCamEnabled
    || settings.resolutionMode !== 'standard'
    || settings.captureFormat !== 'jpeg'
    || settings.bracketingMode !== 'off';
}

export const AUTOMATIC_CAPTURE: Partial<ManualCameraSettings> = {
  iso: 'auto',
  shutterSpeedSec: 'auto',
  focusDistanceMeters: 'auto',
  whiteBalanceKelvin: 'auto',
  whiteBalanceTint: 0,
  evCompensation: 0,
  dualCamEnabled: false,
  resolutionMode: 'standard',
  captureFormat: 'jpeg',
  bracketingMode: 'off',
};

export function usesLandscapeLayout(width: number, height: number, phoneFrame: boolean): boolean {
  return !phoneFrame && width > height && width >= 560;
}
