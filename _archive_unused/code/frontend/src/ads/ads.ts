import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Platform } from 'react-native';
import mobileAds, {
  AdEventType,
  InterstitialAd,
  RewardedAd,
  RewardedAdEventType,
} from 'react-native-google-mobile-ads';

export const adsEnabled =
  Platform.OS === 'android' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const ANDROID_INTERSTITIAL_UNIT_ID = 'ca-app-pub-8747629647202579/8007408485';
const ANDROID_REWARDED_UNIT_ID = 'ca-app-pub-8747629647202579/7540845877';

export type RewardedAdStatus = {
  loading: boolean;
  loaded: boolean;
  showing: boolean;
};

const rewardStatus: RewardedAdStatus = { loading: false, loaded: false, showing: false };
const rewardStatusListeners = new Set<(status: RewardedAdStatus) => void>();
let initialization: Promise<void> | null = null;
let interstitial: InterstitialAd | null = null;
let rewarded: RewardedAd | null = null;
let interstitialLoaded = false;
let rewardEarned = false;
let rewardCallback: (() => void) | null = null;
let interstitialRetryTimer: ReturnType<typeof setTimeout> | null = null;
let rewardedRetryTimer: ReturnType<typeof setTimeout> | null = null;

const emitRewardStatus = () => {
  rewardStatusListeners.forEach((listener) => listener({ ...rewardStatus }));
};

const setRewardStatus = (next: Partial<RewardedAdStatus>) => {
  Object.assign(rewardStatus, next);
  emitRewardStatus();
};

export const getRewardedAdStatus = () => ({ ...rewardStatus });

export const subscribeRewardedAdStatus = (listener: (status: RewardedAdStatus) => void) => {
  rewardStatusListeners.add(listener);
  return () => {
    rewardStatusListeners.delete(listener);
  };
};

const scheduleRetry = (kind: 'interstitial' | 'rewarded') => {
  const timer = kind === 'interstitial' ? interstitialRetryTimer : rewardedRetryTimer;
  if (timer) return;
  const retry = () => {
    if (kind === 'interstitial') {
      interstitialRetryTimer = null;
      loadInterstitial();
    } else {
      rewardedRetryTimer = null;
      loadRewarded();
    }
  };
  const nextTimer = setTimeout(retry, 5000);
  if (kind === 'interstitial') interstitialRetryTimer = nextTimer;
  else rewardedRetryTimer = nextTimer;
};

const loadInterstitial = () => {
  if (!interstitial) return;
  try {
    interstitial.load();
  } catch (error) {
    console.error('Failed to preload archived interstitial ad:', error);
    scheduleRetry('interstitial');
  }
};

const loadRewarded = () => {
  if (!rewarded) return;
  setRewardStatus({ loading: true, loaded: false });
  try {
    rewarded.load();
  } catch (error) {
    console.error('Failed to preload archived rewarded ad:', error);
    setRewardStatus({ loading: false });
    scheduleRetry('rewarded');
  }
};

export const initAds = async () => {
  if (!adsEnabled) return;
  if (!initialization) {
    initialization = mobileAds()
      .initialize()
      .then(() => {
        interstitial = InterstitialAd.createForAdRequest(ANDROID_INTERSTITIAL_UNIT_ID);
        rewarded = RewardedAd.createForAdRequest(ANDROID_REWARDED_UNIT_ID);

        interstitial.addAdEventListener(AdEventType.LOADED, () => {
          interstitialLoaded = true;
          if (interstitialRetryTimer) clearTimeout(interstitialRetryTimer);
          interstitialRetryTimer = null;
        });
        interstitial.addAdEventListener(AdEventType.CLOSED, () => {
          interstitialLoaded = false;
          loadInterstitial();
        });
        interstitial.addAdEventListener(AdEventType.ERROR, (error) => {
          console.error('Archived interstitial ad error:', error);
          interstitialLoaded = false;
          scheduleRetry('interstitial');
        });

        rewarded.addAdEventListener(AdEventType.LOADED, () => {
          if (rewardedRetryTimer) clearTimeout(rewardedRetryTimer);
          rewardedRetryTimer = null;
          setRewardStatus({ loading: false, loaded: true });
        });
        rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
          if (rewardEarned) return;
          rewardEarned = true;
          try {
            rewardCallback?.();
          } catch (error) {
            console.error('Failed to grant archived rewarded-ad reward:', error);
          }
        });
        rewarded.addAdEventListener(AdEventType.CLOSED, () => {
          rewardCallback = null;
          rewardEarned = false;
          setRewardStatus({ showing: false, loaded: false });
          loadRewarded();
        });
        rewarded.addAdEventListener(AdEventType.ERROR, (error) => {
          console.error('Archived rewarded ad error:', error);
          rewardCallback = null;
          rewardEarned = false;
          setRewardStatus({ showing: false, loaded: false, loading: false });
          scheduleRetry('rewarded');
        });

        loadInterstitial();
        loadRewarded();
      })
      .catch((error: unknown) => {
        initialization = null;
        console.error('Failed to initialize archived Google Mobile Ads:', error);
        throw error;
      });
  }
  await initialization;
};

export const showGameOverAd = async () => {
  await initAds();
  if (!interstitial || !interstitialLoaded) return false;
  interstitialLoaded = false;
  try {
    await interstitial.show();
    return true;
  } catch (error) {
    console.error('Failed to show archived interstitial ad:', error);
    loadInterstitial();
    return false;
  }
};

export const showRewardedAdForExtraMoves = async (onEarnedReward: () => void) => {
  await initAds();
  if (!rewarded || !rewardStatus.loaded || rewardStatus.showing) return false;
  rewardCallback = onEarnedReward;
  rewardEarned = false;
  setRewardStatus({ loaded: false, showing: true });
  try {
    await rewarded.show();
    return true;
  } catch (error) {
    console.error('Failed to show archived rewarded ad:', error);
    rewardCallback = null;
    rewardEarned = false;
    setRewardStatus({ showing: false, loaded: false });
    loadRewarded();
    return false;
  }
};
