export type RewardedAdHandle = {
  load: () => void;
  show: () => Promise<void>;
  addLoadedListener: (listener: () => void) => () => void;
  addEarnedRewardListener: (listener: () => void) => () => void;
  addClosedListener: (listener: () => void) => () => void;
  addErrorListener: (listener: (error: unknown) => void) => () => void;
};

export const getRewardedAdTestUnitId = () => '';

export const initializeRewardedAds = async () => {};

export const createRewardedAd = (_adUnitId: string): RewardedAdHandle | null => null;
