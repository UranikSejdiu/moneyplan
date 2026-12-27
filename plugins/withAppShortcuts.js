const fs = require("fs");
const path = require("path");
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require("expo/config-plugins");

// The long-press menu on the launcher icon. Each entry opens
// <scheme>://shortcut/<id>, which app/+native-intent.tsx turns into a screen.
const name = (id) => `shortcut_${id.replace(/-/g, "_")}`;

function writeResource(root, folder, file, contents) {
  const dir = path.join(root, "android", "app", "src", "main", "res", folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), `<?xml version="1.0" encoding="utf-8"?>\n${contents}\n`, "utf8");
}

module.exports = function withAppShortcuts(config, { color, items }) {
  const packageId = config.android.package;
  const scheme = [config.scheme].flat()[0];

  const withResources = withDangerousMod(config, ["android", async (cfg) => {
    const root = cfg.modRequest.projectRoot;
    writeResource(root, "xml", "shortcuts.xml", `<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
${items.map(({ id }) => `  <shortcut android:shortcutId="${id}" android:enabled="true" android:icon="@drawable/ic_shortcut_add" android:shortcutShortLabel="@string/${name(id)}">
    <intent android:action="android.intent.action.VIEW" android:data="${scheme}://shortcut/${id}" android:targetPackage="${packageId}" android:targetClass="${packageId}.MainActivity" />
  </shortcut>`).join("\n")}
</shortcuts>`);
    writeResource(root, "values", "shortcut_strings.xml", `<resources>
${items.map(({ id, label }) => `  <string name="${name(id)}">${label}</string>`).join("\n")}
</resources>`);
    writeResource(root, "drawable", "ic_shortcut_add.xml", `<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
  <path android:fillColor="${color}" android:pathData="M24,2a22,22 0 1,0 0.01,0z" />
  <path android:fillColor="#FFFFFF" android:pathData="M22,14h4v8h8v4h-8v8h-4v-8h-8v-4h8z" />
</vector>`);
    return cfg;
  }]);

  return withAndroidManifest(withResources, (cfg) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(cfg.modResults);
    activity["meta-data"] = [
      ...(activity["meta-data"] ?? []).filter((entry) => entry.$["android:name"] !== "android.app.shortcuts"),
      { $: { "android:name": "android.app.shortcuts", "android:resource": "@xml/shortcuts" } },
    ];
    return cfg;
  });
};
