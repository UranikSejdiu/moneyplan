# Release MoneyPlan for Android

Use Node from `.nvmrc`. Increase the patch version in `package.json`, both root version entries in `package-lock.json`, and `expo.version` in `app.json`. Increment `expo.android.versionCode`.

The Android workflow uses the original release signing key for `com.uranik.budget`. Configure the Actions secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, and `KEY_PASSWORD` from the existing signing backup. For a local build restore the original key and properties under the ignored `credentials/` folder.

Push the version bump to main. When `app.json` or `package.json` changes and no `budget-v<version>` tag exists yet, the Android workflow validates, builds and publishes the signed APK automatically. Pushes that keep an already released version only run the short plan job. To build without publishing, or to retry a failed release, run Android manually on main and select Publish as needed. The updater uses `budget-v<version>` and the filename `Budget-<version>.apk`.

The first APK here is the original signed Personal-Hub release. Those installations still check Personal-Hub. To move them, publish the first signed build containing this repository's updater to both release feeds under its matching tag and filename. Verify an in-place upgrade retains app data before rolling out that transition.
