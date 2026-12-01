const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const identity = {"apkPrefix": "Budget", "tagPrefix": "budget-v", "packageId": "com.uranik.budget"};
const { version } = require('../package.json');
const lock = require('../package-lock.json');
const { expo } = require('../app.json');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

assert.match(version, /^\d+\.\d+\.\d+$/);
assert.equal(expo.version, version);
assert.equal(lock.version, version);
assert.equal(lock.packages[''].version, version);
assert.equal(expo.android.package, identity.packageId);
assert.ok(Number.isSafeInteger(expo.android.versionCode) && expo.android.versionCode > 0);
const tag = identity.tagPrefix + version;
if (process.env.PUBLISH === 'true') {
  assert.equal(process.env.GITHUB_REF, 'refs/heads/main', 'Publish from main');
  const tags = git('tag', '--list', identity.tagPrefix + '*', '--sort=-version:refname').split('\n')
    .filter(value => /^\d+\.\d+\.\d+$/.test(value.slice(identity.tagPrefix.length)));
  if (tags.length) {
    const previous = JSON.parse(git('show', tags[0] + ':app.json')).expo;
    const old = previous.version.split('.').map(Number);
    const delta = version.split('.').map((n, i) => Number(n) - old[i]).find(n => n !== 0);
    assert.ok(delta > 0 && expo.android.versionCode > previous.android.versionCode, 'Increase both version and Android version code');
  }
}
const apk = identity.apkPrefix + '-' + version + '.apk';
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `tag=${tag}\napk=${apk}\n`);
console.log(tag, apk);
