// Dependency guards for known-vulnerable packages, read from pnpm-lock.yaml.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lock = fs.readFileSync(path.join(__dirname, '../pnpm-lock.yaml'), 'utf8');
// SDK 58 removed the vulnerable query-string/decoder chain entirely.
const expo = lock.match(/^ {6}expo:\n {8}specifier: .*\n {8}version: (\d+)\./m);
assert.ok(expo && expo[1] === '58', 'Expo SDK 58 is locked');
for (const [, name, version] of lock.matchAll(/^ {2}'?(@?[^@\s']+)@(\d+\.\d+\.\d+)[^:\n]*'?:$/gm)) {
  assert.notEqual(name, 'decode-uri-component', 'Retired vulnerable URL-decoder chain must stay removed');
  if (name === 'shell-quote') {
    const [major, minor] = version.split('.').map(Number);
    assert.ok(major > 1 || (major === 1 && minor >= 11));
  }
}
console.log('Security checks passed: SDK 58 dependency guards.');
