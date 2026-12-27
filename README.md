# Monthly

An offline Android planner for monthly budgets, savings, and repayments.

![Monthly preview](screenshots/covers/thumbnail.png)

[Download the Android APK](https://github.com/UranikSejdiu/moneyplan/releases/latest) · [Light screenshots](screenshots/light) · [Dark screenshots](screenshots/dark)

Previously MoneyPlan, and before that Budget. The display name is Monthly; the existing package, database, backup format, deep links, release tags, signing key, and APK updater filename remain compatible.

Brand assets and editable SVGs live in `assets/branding/`; regenerate with `node scripts/export-branding.cjs`. Both savings deposits and withdrawals, full history, recurring expenses, monthly plans, repayment management, imports, exports, and year closing remain available.

Alerts use the shared `AppAlerts` host at the top of the app and inside each native modal window. Standard alerts last one second; expense Undo stays available for ten. Validation and detailed errors remain inline, and cancellations stay silent. `pnpm run check:alerts` exercises real action handlers with mocked native IO, including failed writes, without starting a server or touching installed app data; it is also part of `pnpm run validate`. These checks do not replace a visual device pass.

Independent Expo app. Android package: `com.uranik.budget`.
Database: `budget_data`. Deep link scheme: `uranikbudget`.
No workspace dependencies. Use Node 24.

## Develop and verify

```sh
pnpm install --frozen-lockfile
pnpm run validate
pnpm run bundle:check
pnpm start
```

## Everyday use

Swipe an expense or payment to the right to mark it paid or unpaid; Undo is offered.
Long-press the app icon for Add expense. Settings has optional bill reminders: once a
month, on the day you pick, while bills are unpaid.

## Backup and restore

Settings shows when the last backup was saved. Weekly auto-export is optional: pick a
folder, and a copy is saved there when you open the app a week or more after the last
one. The last two copies are kept.

Settings → Backup & restore → Export saves a plain JSON file. Import shows the
record counts, then replaces the current records after saving a recovery copy,
preserving IDs, timestamps, ordering, and relationships. The internal recovery
snapshot stays in the app's private storage.

The backup payload uses `uranik-budget.backup` version 1 and contains only
this app's records. Other apps' backups, including retired Personal Hub
backups, are rejected. Exports include the theme and currency preferences.
Legacy vibration fields are accepted but ignored. Older backups leave missing
preferences unchanged. Preference write failures are reported separately from
a committed record import.

## Build and release

Restore the existing Hub signing key into ignored `credentials/` files:
`release-keystore.jks` and `keystore.properties` with `STORE_PASSWORD`,
`KEY_ALIAS`, and `KEY_PASSWORD`. Run `pnpm run build:apk` to produce
`build/Budget-<version>.apk`. Release builds require these credentials.
Never change the signing key after distributing the first release.

For signed builds and releases, see [the release guide](.github/RELEASING.md).

Increment package.json, app.json version, and versionCode
together. The updater checks only this app's tags and exact APK filename in
`UranikSejdiu/moneyplan`, at startup and on demand from Settings.

Android 7+ is supported; compile/target SDK is Android 17 (37). Automated tests
exercise migration, export round trips, recovery, disk/SQL failures, release
identity, and updater isolation. Actual installation, permissions, and restore
must also be tested on a phone.

Original source follows the included PolyForm Noncommercial license.

## Security maintenance

Monthly uses Expo SDK 58, React 19.3 and React Native 0.88.1 with matching
native modules. This removes the old Zod 3 tooling dependency and the vulnerable
query-string/URL-decoder chain. Their compatibility adapter is no longer needed.
The critical `shell-quote` dependency is also updated.

`pnpm run check:security` runs the SDK 58 dependency guards.
`pnpm run validate` starts with `pnpm run check:dependency-audit`. It checks the
locked runtime and development dependencies and fails on moderate or higher advisories.

Native projects are generated from app.json. The Windows CMake plugin keeps
generated object paths below the Windows limit and runs on each prebuild.
