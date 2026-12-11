import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  InterstitialAd,
  RewardedAd,
  RewardedAdEventType,
} from 'react-native-google-mobile-ads';
import type { InterstitialAdHandle, RewardedAdHandle } from './rewardedAds';

const ANDROID_REWARDED_AD_UNIT_ID = 'ca-app-pub-8747629647202579/7540845877';
const ANDROID_INTERSTITIAL_AD_UNIT_ID = 'ca-app-pub-8747629647202579/8007408485';

let initialization: Promise<boolean> | null = null;

export const getRewardedAdUnitId = () =>
  Platform.OS === 'android' ? ANDROID_REWARDED_AD_UNIT_ID : null;

export const getInterstitialAdUnitId = () =>
  Platform.OS === 'android' ? ANDROID_INTERSTITIAL_AD_UNIT_ID : null;

export const initializeMobileAds = () => {
  if (
    Platform.OS !== 'android' ||
    Constants.executionEnvironment === ExecutionEnvironment.StoreClient
  ) {
    return Promise.resolve(false);
  }
  if (!initialization) {
    initialization = mobileAds()
      .initialize()
      .then(() => true)
      .catch((error: unknown) => {
        initialization = null;
        throw error;
      });
  }
  return initialization;
};

export const createRewardedAd = (adUnitId: string): RewardedAdHandle => {
  const ad = RewardedAd.createForAdRequest(adUnitId);
  return {
    load: () => ad.load(),
    show: () => ad.show(),
    addLoadedListener: (listener) =>
      ad.addAdEventListener(RewardedAdEventType.LOADED, listener),
    addEarnedRewardListener: (listener) =>
      ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, listener),
    addClosedListener: (listener) =>
      ad.addAdEventListener(AdEventType.CLOSED, listener),
    addErrorListener: (listener) =>
      ad.addAdEventListener(AdEventType.ERROR, listener),
  };
};

export const createInterstitialAd = (adUnitId: string): InterstitialAdHandle => {
  const ad = InterstitialAd.createForAdRequest(adUnitId);
  return {
    load: () => ad.load(),
    show: () => ad.show(),
    addLoadedListener: (listener) =>
      ad.addAdEventListener(AdEventType.LOADED, listener),
    addClosedListener: (listener) =>
      ad.addAdEventListener(AdEventType.CLOSED, listener),
    addErrorListener: (listener) =>
      ad.addAdEventListener(AdEventType.ERROR, listener),
  };
};
