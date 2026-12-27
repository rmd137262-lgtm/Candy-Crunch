const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

const gradleDistribution = /^(distributionUrl=.*\/gradle-)[^\r\n/]+(-(?:bin|all)\.zip)$/m;

module.exports = (config) =>
  withDangerousMod(config, [
    'android',
    async (config) => {
      const wrapperPath = path.join(
        config.modRequest.platformProjectRoot,
        'gradle',
        'wrapper',
        'gradle-wrapper.properties',
      );
      const contents = await fs.promises.readFile(wrapperPath, 'utf8');

      if (!gradleDistribution.test(contents)) {
        throw new Error(`Could not find the Gradle distribution URL in ${wrapperPath}.`);
      }

      const updatedContents = contents.replace(
        gradleDistribution,
        (_, prefix, suffix) => `${prefix}8.14.9${suffix}`,
      );
      if (updatedContents !== contents) {
        await fs.promises.writeFile(wrapperPath, updatedContents);
      }

      return config;
    },
  ]);
