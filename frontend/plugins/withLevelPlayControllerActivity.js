const { withAndroidManifest } = require('@expo/config-plugins');

const controllerActivity = 'com.ironsource.sdk.controller.ControllerActivity';

module.exports = (config) =>
  withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const application = manifest.application?.[0];
    if (!application) {
      throw new Error('Could not find the Android application for the LevelPlay activity override.');
    }

    application.activity ??= [];
    let activity = application.activity.find(
      (entry) => entry.$?.['android:name'] === controllerActivity,
    );
    if (!activity) {
      activity = { $: { 'android:name': controllerActivity } };
      application.activity.push(activity);
    }

    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
    activity.$['android:screenOrientation'] = 'unspecified';
    activity.$['android:resizeableActivity'] = 'true';
    activity.$['tools:replace'] =
      'android:screenOrientation,android:resizeableActivity';
    return config;
  });
