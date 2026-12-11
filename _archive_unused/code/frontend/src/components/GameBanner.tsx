import React, { Component, ReactNode } from "react";
import Constants, { ExecutionEnvironment } from "expo-constants";
import { Platform, View } from "react-native";
import { BannerAd, BannerAdSize } from "react-native-google-mobile-ads";

const ANDROID_BANNER = "ca-app-pub-8747629647202579/2054247419";
const enabled =
  Platform.OS === "android" &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

class BannerErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error("Banner ad rendering failed:", error);
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export default function GameBanner() {
  if (!enabled) return null;

  const unitId = Platform.OS === "android" ? ANDROID_BANNER : null;

  if (!unitId) return null;

  return (
    <BannerErrorBoundary>
      <View style={{ alignItems: "center", minHeight: 50, justifyContent: "center" }}>
        <BannerAd
          unitId={unitId}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={{ requestNonPersonalizedAdsOnly: true }}
          onAdFailedToLoad={(error) => console.error("Banner ad failed to load:", error)}
        />
      </View>
    </BannerErrorBoundary>
  );
}

