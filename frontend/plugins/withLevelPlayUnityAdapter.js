const { withAppBuildGradle } = require('@expo/config-plugins');

const adapterDependency =
  "implementation 'com.unity3d.ads-mediation:unityads-adapter:5.17.0'";

module.exports = (config) =>
  withAppBuildGradle(config, (config) => {
    const { contents } = config.modResults;
    if (contents.includes('com.unity3d.ads-mediation:unityads-adapter')) {
      return config;
    }

    const dependenciesBlock = /dependencies\s*\{/;
    const match = dependenciesBlock.exec(contents);
    if (!match) {
      throw new Error('Could not find the app dependencies block for the LevelPlay Unity adapter.');
    }

    const insertionIndex = match.index + match[0].length;
    config.modResults.contents =
      contents.slice(0, insertionIndex) +
      `\n    ${adapterDependency}` +
      contents.slice(insertionIndex);
    return config;
  });
