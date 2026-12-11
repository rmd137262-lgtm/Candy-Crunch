export const adsEnabled = false;

export type RewardedAdStatus = {
  loading: boolean;
  loaded: boolean;
  showing: boolean;
};

export const getRewardedAdStatus = (): RewardedAdStatus => ({
  loading: false,
  loaded: false,
  showing: false,
});

export const subscribeRewardedAdStatus = (_listener: (status: RewardedAdStatus) => void) => () => {};
export const initAds = async () => {};
export const showGameOverAd = async () => false;
export const showRewardedAdForExtraMoves = async (_onEarnedReward: () => void) => false;
