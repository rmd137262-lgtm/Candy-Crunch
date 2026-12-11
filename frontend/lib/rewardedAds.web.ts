import type { InterstitialAdHandle, RewardedAdHandle } from './rewardedAds';

export const getRewardedAdUnitId = (): string | null => null;
export const getInterstitialAdUnitId = (): string | null => null;
export const initializeMobileAds = async (): Promise<boolean> => false;
export const createRewardedAd = (_adUnitId: string): RewardedAdHandle | null => null;
export const createInterstitialAd = (_adUnitId: string): InterstitialAdHandle | null => null;
