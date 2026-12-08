const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
process.env.NODE_ENV = 'production';
const profile = process.env.ANDROID_BUILD_PROFILE || 'universal';
if (!['universal', 'arm64-test'].includes(profile)) throw new Error('Unknown Android build profile');
// CI already lints in `pnpm run validate`, so the release lint only runs locally.
const lint = process.env.CI === 'true' ? ['-x', 'lintVitalRelease'] : ['lintVitalRelease'];
const gradleArgs = [...lint, 'assembleRelease', '--build-cache', '--profile', '--console=plain'];
if (profile === 'arm64-test') gradleArgs.push('-PreactNativeArchitectures=arm64-v8a');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

run(process.execPath, [require.resolve('expo/bin/cli'), 'prebuild', '--no-clean', '--platform', 'android', '--no-install']);
const native = path.join(root, 'android');
if (process.platform !== 'win32') fs.chmodSync(path.join(native, 'gradlew'), 0o755);
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  (process.platform === 'win32' && path.join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk'));
if (!fs.existsSync(path.join(native, 'local.properties')) && sdk && fs.existsSync(sdk)) {
  fs.writeFileSync(path.join(native, 'local.properties'), `sdk.dir=${sdk.replaceAll('\\', '/').replace(':', '\\:')}\n`);
}
if (!fs.existsSync(path.join(root, 'credentials/release-keystore.jks'))) {
  throw new Error('Release APKs require credentials/release-keystore.jks and credentials/keystore.properties. Restore the existing Hub signing key; never distribute a debug-signed first release.');
}
if (process.platform === 'win32') {
  run('cmd.exe', ['/d', '/s', '/c', 'gradlew.bat ' + gradleArgs.join(' ')], { cwd: native });
} else {
  run('./gradlew', gradleArgs, { cwd: native });
}
const version = require('../package.json').version;
const output = path.join(root, 'build', `Budget-${version}${profile === 'arm64-test' ? '-arm64-test' : ''}.apk`);
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.copyFileSync(path.join(native, 'app/build/outputs/apk/release/app-release.apk'), output);
console.log(`APK: ${output}`);
