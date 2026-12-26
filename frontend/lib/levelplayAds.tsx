import type { StyleProp, ViewStyle } from 'react-native';
import type {
  LevelPlayInterstitialAd,
  LevelPlayRewardedAd,
} from 'unity-levelplay-mediation';

export const LEVELPLAY_ADS_CONFIG = {
  bannerAdUnitId: 'xox0lgaidsrei90m',
  interstitialAdUnitId: 'xyazsfy97oxl2g65',
  rewardedAdUnitId: '5n2a4baz4i8ot3ie',
} as const;

export type LevelPlayBannerProps = {
  style?: StyleProp<ViewStyle>;
  onLoaded: () => void;
  onFailed: (error: unknown) => void;
};

export const isLevelPlayConfigured = () => false;
export const initializeLevelPlay = async (): Promise<boolean> => false;
export const createLevelPlayRewardedAd = (_adUnitId: string): LevelPlayRewardedAd | null => null;
export const createLevelPlayInterstitialAd = (_adUnitId: string): LevelPlayInterstitialAd | null => null;
export const LevelPlayBanner = (_props: LevelPlayBannerProps) => null;
