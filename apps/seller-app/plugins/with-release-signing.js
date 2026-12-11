/* global require, module -- run by expo prebuild under Node, as CommonJS */
// The seller app's release signing (deploy/README.md, "The seller app's release"). As the listener's (agreed 2026-11-03):
// the real key and its password stay on the owner's computer, in the properties file LYTRO_SELLER_KEY names, made once by
// scripts/new-release-key.sh. Nothing secret is written here or by prebuild: the generated build.gradle reads that file
// when Gradle runs, so the passwords are never copied into the project.
//
// Without LYTRO_SELLER_KEY the release build keeps the template's debug signing, so CI's test and preview APKs are what
// they were. With it set, a missing file or field stops the build instead of quietly signing with the debug key.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARK = '// Lytro: release signing (plugins/with-release-signing.js)';

const BLOCK = `
${MARK}
def lytroSellerKey = providers.environmentVariable('LYTRO_SELLER_KEY').orNull
if (lytroSellerKey != null && !lytroSellerKey.trim().isEmpty()) {
    def keyFile = file(lytroSellerKey.trim())
    if (!keyFile.isFile()) {
        throw new GradleException("LYTRO_SELLER_KEY names \${keyFile}, which isn't there. Unset it for a debug-signed build.")
    }
    def key = new Properties()
    keyFile.withReader('UTF-8') { key.load(it) }
    ['storeFile', 'storePassword', 'keyAlias', 'keyPassword'].each { field ->
        def value = key.getProperty(field)
        if (value == null || value.trim().isEmpty()) {
            throw new GradleException("LYTRO_SELLER_KEY's file \${keyFile} has no \${field}.")
        }
    }
    def store = file(key.getProperty('storeFile').trim())
    if (!store.isFile()) {
        throw new GradleException("The key file \${store}, named by \${keyFile}, isn't there.")
    }
    android.signingConfigs.create('lytroRelease') {
        storeFile store
        storePassword key.getProperty('storePassword')
        keyAlias key.getProperty('keyAlias').trim()
        keyPassword key.getProperty('keyPassword')
    }
    android.buildTypes.release.signingConfig android.signingConfigs.lytroRelease
    logger.lifecycle("Signing the release with the key at \${store}")
}
`;

function withReleaseSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('with-release-signing: expected a Groovy android/app/build.gradle');
    }
    if (!mod.modResults.contents.includes(MARK)) {
      mod.modResults.contents = `${mod.modResults.contents.trimEnd()}\n${BLOCK}`;
    }
    return mod;
  });
}

module.exports = withReleaseSigning;
