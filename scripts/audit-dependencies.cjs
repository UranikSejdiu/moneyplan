// Audits runtime and development dependencies from pnpm-lock.yaml without
// installing packages or running lifecycle scripts.
const { spawnSync } = require('node:child_process');
const pnpmCli = process.env.npm_execpath;
if (!pnpmCli) throw new Error('Run pnpm run check:dependency-audit.');
const args = ['audit', '--audit-level', 'moderate'];
const result = /\.[cm]?js$/.test(pnpmCli)
  ? spawnSync(process.execPath, [pnpmCli, ...args], { stdio: 'inherit' })
  : spawnSync(pnpmCli, args, { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
