import React from 'react';
import {
  requireNativeViewManager,
  requireOptionalNativeModule,
} from 'expo-modules-core';
import { Platform, type ViewProps } from 'react-native';

export const UNITY_ADS_CONFIG = {
  gameId: '800554218',
  bannerPlacementId: 'BP_Banner_Android',
  interstitialPlacementId: 'BP_Interstitial_Android',
  rewardedPlacementId: 'BP_Rewarded_Android',
  testMode: false,
} as const;

type UnityAdsNativeModule = {
  initialize: () => Promise<boolean>;
  loadAd: (placementId: string) => Promise<boolean>;
  showAd: (placementId: string) => Promise<boolean>;
};

type UnityBannerProps = ViewProps & {
  placementId: string;
};

const nativeUnityAds =
  Platform.OS === 'android'
    ? requireOptionalNativeModule<UnityAdsNativeModule>('UnityAds')
    : null;

const NativeUnityBanner =
  Platform.OS === 'android' && nativeUnityAds
    ? requireNativeViewManager<UnityBannerProps>('UnityAds')
    : null;

let initialization: Promise<boolean> | null = null;

export const isUnityAdsAvailable = () =>
  Platform.OS === 'android' && nativeUnityAds !== null;

export const initializeUnityAds = () => {
  if (!isUnityAdsAvailable() || !nativeUnityAds) {
    return Promise.resolve(false);
  }
  if (!initialization) {
    initialization = nativeUnityAds.initialize().catch((error: unknown) => {
      initialization = null;
      throw error;
    });
  }
  return initialization;
};

export const loadUnityAd = (placementId: string) => {
  if (!isUnityAdsAvailable() || !nativeUnityAds) {
    return Promise.reject(new Error('Unity Ads is unavailable on this platform.'));
  }
  return nativeUnityAds.loadAd(placementId);
};

export const showUnityAd = (placementId: string) => {
  if (!isUnityAdsAvailable() || !nativeUnityAds) {
    return Promise.reject(new Error('Unity Ads is unavailable on this platform.'));
  }
  return nativeUnityAds.showAd(placementId);
};

export function UnityAdsBanner({ style }: Pick<UnityBannerProps, 'style'>) {
  if (!NativeUnityBanner) return null;
  return (
    <NativeUnityBanner
      placementId={UNITY_ADS_CONFIG.bannerPlacementId}
      style={style}
    />
  );
}
