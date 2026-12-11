export type RewardedAdHandle = {
  load: () => void;
  show: () => Promise<void>;
  addLoadedListener: (listener: () => void) => () => void;
  addEarnedRewardListener: (listener: () => void) => () => void;
  addClosedListener: (listener: () => void) => () => void;
  addErrorListener: (listener: (error: unknown) => void) => () => void;
};

export type InterstitialAdHandle = {
  load: () => void;
  show: () => Promise<void>;
  addLoadedListener: (listener: () => void) => () => void;
  addClosedListener: (listener: () => void) => () => void;
  addErrorListener: (listener: (error: unknown) => void) => () => void;
};

export const getRewardedAdUnitId = (): string | null => null;

export const getInterstitialAdUnitId = (): string | null => null;

export const initializeMobileAds = async (): Promise<boolean> => false;

export const createRewardedAd = (_adUnitId: string): RewardedAdHandle | null => null;

export const createInterstitialAd = (_adUnitId: string): InterstitialAdHandle | null => null;
