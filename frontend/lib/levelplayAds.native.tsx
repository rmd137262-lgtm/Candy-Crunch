import React, { useRef } from 'react';
import { Platform } from 'react-native';
import {
  LevelPlay,
  LevelPlayAdSize,
  LevelPlayBannerAdView,
  LevelPlayInitRequest,
  LevelPlayInterstitialAd,
  LevelPlayRewardedAd,
} from 'unity-levelplay-mediation';
import type { LevelPlayBannerAdViewMethods } from 'unity-levelplay-mediation';
import {
  LEVELPLAY_ADS_CONFIG,
  type LevelPlayBannerProps,
} from './levelplayAds';

export { LEVELPLAY_ADS_CONFIG } from './levelplayAds';

const appKey = process.env.EXPO_PUBLIC_LEVELPLAY_APP_KEY?.trim() ?? '';
const hasUsableAppKey =
  appKey.length > 0 &&
  !appKey.startsWith('[') &&
  !/paste|yahan|placeholder/i.test(appKey);

let initialization: Promise<boolean> | null = null;

export const isLevelPlayConfigured = () =>
  Platform.OS === 'android' && hasUsableAppKey;

export const initializeLevelPlay = (): Promise<boolean> => {
  if (!isLevelPlayConfigured()) return Promise.resolve(false);
  if (!initialization) {
    const request = LevelPlayInitRequest.builder(appKey).build();
    initialization = new Promise<boolean>((resolve, reject) => {
      void LevelPlay.init(request, {
        onInitSuccess: () => resolve(true),
        onInitFailed: (error) => reject(new Error(`LevelPlay initialization failed: ${JSON.stringify(error)}`)),
      }).catch(reject);
    }).catch((error: unknown) => {
      initialization = null;
      throw error;
    });
  }
  return initialization;
};

export const createLevelPlayRewardedAd = (adUnitId: string) =>
  new LevelPlayRewardedAd(adUnitId);

export const createLevelPlayInterstitialAd = (adUnitId: string) =>
  new LevelPlayInterstitialAd(adUnitId);

export function LevelPlayBanner({ style, onLoaded, onFailed }: LevelPlayBannerProps) {
  const bannerRef = useRef<LevelPlayBannerAdViewMethods>(null);
  const didStartLoadingRef = useRef(false);

  return (
    <LevelPlayBannerAdView
      ref={bannerRef}
      adUnitId={LEVELPLAY_ADS_CONFIG.bannerAdUnitId}
      adSize={LevelPlayAdSize.BANNER}
      placementName={null}
      listener={{
        onAdLoaded: onLoaded,
        onAdLoadFailed: onFailed,
      }}
      onLayout={() => {
        if (didStartLoadingRef.current) return;
        didStartLoadingRef.current = true;
        bannerRef.current?.loadAd();
      }}
      style={style}
    />
  );
}
