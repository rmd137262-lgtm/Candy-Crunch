import { useEffect } from "react";
import { LogBox } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useIconFonts } from "@/src/hooks/use-icon-fonts";
import { initializeMobileAds } from "../lib/rewardedAds";
import { initializeUnityAds } from "../lib/unityAds";
import { initializeLevelPlay } from "../lib/levelplayAds";

// Prevent release mode from killing app on unhandled startup errors
if (typeof global !== "undefined" && (global as any).ErrorUtils) {
  (global as any).ErrorUtils.setGlobalHandler((error: any) => {
    console.warn("Handled startup error safely:", error);
  });
}

if (!__DEV__) {
  LogBox.ignoreAllLogs(true);
}

export default function RootLayout() {
  const [loaded, error] = useIconFonts();

  useEffect(() => {
    // Hide after the font loader settles. Do not keep the native splash
    // locked at module scope, where a startup import failure could leave it
    // visible forever.
    if (loaded || error) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loaded, error]);

  useEffect(() => {
    void initializeMobileAds().catch((adError) => {
      console.error("Failed to initialize Google Mobile Ads:", adError);
    });
    void initializeUnityAds().catch((adError) => {
      console.error("Failed to initialize Unity Ads:", adError);
    });
    void initializeLevelPlay().catch((adError) => {
      console.error("Failed to initialize LevelPlay:", adError);
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
