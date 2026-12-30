import { Alert, Linking, Platform } from 'react-native';
import Constants from 'expo-constants';

type InAppUpdateModule = typeof import('sp-react-native-in-app-updates');

let checkedThisColdStart = false;
let updateModule: InAppUpdateModule | null = null;
let updates: InstanceType<InAppUpdateModule['default']> | null = null;
let playStoreUrl: string | null = null;

const openPlayStore = async () => {
  if (!playStoreUrl) return;
  try {
    await Linking.openURL(playStoreUrl);
  } catch {
    try {
      await Linking.openURL(
        `https://play.google.com/store/apps/details?id=${encodeURIComponent(
          Constants.expoConfig?.android?.package ?? '',
        )}`,
      );
    } catch {
      // The update flow is optional; inability to open the store must not affect gameplay.
    }
  }
};

const showStoreFallback = () => {
  Alert.alert(
    'Update available',
    'The in-app update could not start. Would you like to open Google Play instead?',
    [
      { text: 'Skip / Later', style: 'cancel' },
      { text: 'Update', onPress: () => void openPlayStore() },
    ],
  );
};

export async function checkForInAppUpdateOnce(onUpdateDownloaded: () => void) {
  if (checkedThisColdStart) return;
  checkedThisColdStart = true;
  if (Platform.OS !== 'android' || __DEV__) return;

  const packageName = Constants.expoConfig?.android?.package;
  if (!packageName) return;
  playStoreUrl = `https://play.google.com/store/apps/details?id=${encodeURIComponent(packageName)}`;

  try {
    updateModule = await import('sp-react-native-in-app-updates');
    updates = new updateModule.default(false);
    const result = await updates.checkNeedsUpdate({
      curVersion: String(Constants.expoConfig?.android?.versionCode ?? 0),
    });
    const updateInProgress =
      'updateAvailability' in result.other &&
      result.other.updateAvailability === updateModule.IAUAvailabilityStatus.DEVELOPER_TRIGGERED;
    if (!result.shouldUpdate && !updateInProgress) return;

    let fallbackShown = false;
    let updateDownloaded = false;
    const showFallbackOnce = () => {
      if (fallbackShown) return;
      fallbackShown = true;
      showStoreFallback();
    };
    const listener = (event: import('sp-react-native-in-app-updates').StatusUpdateEvent) => {
      if (event.status === updateModule?.IAUInstallStatus.DOWNLOADED) {
        if (updateDownloaded) return;
        updateDownloaded = true;
        updates?.removeStatusUpdateListener(listener);
        updates?.removeIntentSelectionListener(intentListener);
        onUpdateDownloaded();
      } else if (
        event.status === updateModule?.IAUInstallStatus.FAILED &&
        !fallbackShown
      ) {
        updates?.removeStatusUpdateListener(listener);
        updates?.removeIntentSelectionListener(intentListener);
        showFallbackOnce();
      }
    };
    const intentListener = (
      result: import('sp-react-native-in-app-updates').InstallationResult,
    ) => {
      const installResult = Number(result);
      if (
        installResult === updateModule?.IAUInstallStatus.CANCELED ||
        installResult === updateModule?.IAUInstallStatus.INSTALLED
      ) {
        updates?.removeStatusUpdateListener(listener);
        updates?.removeIntentSelectionListener(intentListener);
      }
    };
    updates.addStatusUpdateListener(listener);
    updates.addIntentSelectionListener(intentListener);
    if (result.shouldUpdate) {
      try {
        await updates.startUpdate({
          updateType: updateModule.IAUUpdateKind.FLEXIBLE,
        });
      } catch {
        updates.removeStatusUpdateListener(listener);
        updates.removeIntentSelectionListener(intentListener);
        showFallbackOnce();
      }
    }
  } catch {
    // Expo Go, development builds, offline devices, and non-Play installs are no-ops.
  }
}

export function installDownloadedUpdate() {
  try {
    if (!updates) return;
    updates.installUpdate();
  } catch {
    showStoreFallback();
  }
}
