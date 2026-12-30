# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Unity Ads on Android

Unity Ads is integrated through the local Expo module in `modules/unity-ads` and uses the production Game ID and ad unit IDs in `lib/unityAds.tsx`. The native SDK initializes with test mode disabled. Because this integration includes native Android code, use an Android development or production build; it is unavailable in Expo Go, iOS, and web.

The app preloads Unity rewarded and interstitial placements after SDK initialization. A rewarded or interstitial placement is replenished as soon as its show callback completes or fails, and failed background loads retry after five seconds. The retry is single-flight per placement to avoid duplicate load requests.

## LevelPlay mediation on Android

The app also integrates Unity LevelPlay using `unity-levelplay-mediation` and its Unity Ads Android adapter. Its Android LevelPlay App Key is configured in `lib/levelplayAds.native.tsx`; existing direct Unity Ads and AdMob placements remain available as fallbacks.

LevelPlay Ad Unit IDs are configured in `lib/levelplayAds.tsx`. The ad manager tries LevelPlay first, then the existing direct Unity Ads placement, then the existing AdMob placement for rewarded and interstitial ads. It permits only one fullscreen ad at a time. For banners, LevelPlay is attempted first and the existing Unity banner is shown after a LevelPlay load failure. Unity Ads and AdMob must also be enabled/configured as networks for the app in the LevelPlay dashboard; configure the Unity network there with Game ID `800554218`. The adapter dependency alone does not configure account credentials or bidding.

## Google Play flexible updates

Android production builds check for a Play Store update once at cold launch. Play Core's flexible flow lets the player continue using the game while the update downloads; a restart prompt appears when the download is ready. This native integration is unavailable in Expo Go and development builds, and update checks are limited to Google Play installs. Rebuild the Android app after changing native dependencies.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **app-example** directory and create a blank **app** directory where you can start developing.

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
