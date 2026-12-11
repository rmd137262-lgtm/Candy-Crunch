import mobileAds, {
  AdEventType,
  RewardedAd,
  RewardedAdEventType,
  TestIds,
} from 'react-native-google-mobile-ads';
import type { RewardedAdHandle } from './rewardedAds';

export const getRewardedAdTestUnitId = () => TestIds.REWARDED;

export const initializeRewardedAds = async () => {
  await mobileAds().initialize();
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
