import React, { Component, useEffect, useState } from "react";
import { LogBox, Text, TouchableOpacity, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { useIconFonts } from "@/src/hooks/use-icon-fonts";
import { initializeMobileAds } from "../lib/rewardedAds";
import { initializeUnityAds } from "../lib/unityAds";
import { initializeLevelPlay } from "../lib/levelplayAds";
import {
  checkForInAppUpdateOnce,
  installDownloadedUpdate,
} from "../src/utils/inAppUpdateManager";
import { reportGameError } from "../src/utils/gameHealthMonitor";

type ErrorBoundaryState = { error: Error | null };

class AppErrorBoundary extends Component<
  React.PropsWithChildren,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportGameError(error, {
      action: "react.error-boundary",
      stack: `${error.stack ?? error.message}\n${info.componentStack ?? ""}`,
    });
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.errorScreen}>
          <Text style={styles.errorTitle}>The game hit a problem</Text>
          <Text style={styles.errorMessage}>
            Your progress is saved where possible. Tap below to resume.
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => this.setState({ error: null })}
            style={styles.resumeButton}
          >
            <Text style={styles.resumeButtonText}>Resume Game</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

if (!__DEV__) {
  LogBox.ignoreAllLogs(true);
}

export default function RootLayout() {
  const [loaded, error] = useIconFonts();
  const [updateDownloaded, setUpdateDownloaded] = useState(false);

  useEffect(() => {
    // Hide after the font loader settles. Do not keep the native splash
    // locked at module scope, where a startup import failure could leave it
    // visible forever.
    if (loaded || error) {
      SplashScreen.hideAsync().catch((hideError) => {
        console.error("Failed to hide the splash screen:", hideError);
      });
    }
  }, [loaded, error]);

  useEffect(() => {
    void initializeMobileAds().catch((adError) => {
      reportGameError(adError, { action: "ad.initialize:admob" });
    });
    void initializeUnityAds().catch((adError) => {
      reportGameError(adError, { action: "ad.initialize:unity" });
    });
    void initializeLevelPlay().catch((adError) => {
      reportGameError(adError, { action: "ad.initialize:levelplay" });
    });
  }, []);

  useEffect(() => {
    void checkForInAppUpdateOnce(() => setUpdateDownloaded(true));
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AppErrorBoundary>
        <SafeAreaProvider>
          {updateDownloaded ? (
            <View style={styles.updateBanner}>
              <Text style={styles.updateText}>Update downloaded and ready to install.</Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={installDownloadedUpdate}
                style={styles.updateButton}
              >
                <Text style={styles.updateButtonText}>Restart</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          <Stack screenOptions={{ headerShown: false }} />
        </SafeAreaProvider>
      </AppErrorBoundary>
    </GestureHandlerRootView>
  );
}

const styles = {
  errorScreen: {
    flex: 1,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    padding: 28,
    backgroundColor: "#160E2B",
  },
  errorTitle: {
    color: "#FFFFFF",
    fontSize: 24,
    fontWeight: "700" as const,
    textAlign: "center" as const,
  },
  errorMessage: {
    color: "#E5DDF8",
    fontSize: 15,
    marginTop: 12,
    textAlign: "center" as const,
  },
  resumeButton: {
    backgroundColor: "#F5C842",
    borderRadius: 24,
    marginTop: 24,
    paddingHorizontal: 26,
    paddingVertical: 13,
  },
  resumeButtonText: {
    color: "#24153E",
    fontSize: 16,
    fontWeight: "700" as const,
  },
  updateBanner: {
    alignItems: "center" as const,
    backgroundColor: "#24153E",
    flexDirection: "row" as const,
    justifyContent: "space-between" as const,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  updateText: {
    color: "#FFFFFF",
    flex: 1,
    fontSize: 13,
    marginRight: 12,
  },
  updateButton: {
    backgroundColor: "#F5C842",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  updateButtonText: {
    color: "#24153E",
    fontSize: 14,
    fontWeight: "700" as const,
  },
};
