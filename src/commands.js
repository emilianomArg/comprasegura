// Comandos que se ejecutan en el celular (sin root, como usuario "shell").
// Cada clave produce un texto crudo que luego interpreta evaluate.js.
// Todos son de solo lectura: no modifican nada en el equipo.

const SU_PATHS = [
  "/system/bin/su", "/system/xbin/su", "/sbin/su", "/system_ext/bin/su",
  "/vendor/bin/su", "/product/bin/su", "/debug_ramdisk/su",
  "/data/local/su", "/data/local/bin/su", "/data/local/xbin/su",
];

export const COMMANDS = {
  props: "getprop",
  bootHistory: "getprop persist.sys.boot.reason.history",
  deviceTime: "date +%s",
  su: `for p in ${SU_PATHS.join(" ")}; do [ -e $p ] && echo $p; done; which su 2>/dev/null; true`,
  rootMounts: "grep -iE 'magisk|kernelsu|ksu|apatch' /proc/mounts 2>/dev/null | head -5; true",
  thirdPartyApps: "pm list packages -3 -f -i",
  allApps: "pm list packages",
  accounts: "dumpsys account",
  devicePolicy: "dumpsys device_policy",
  users: "pm list users",
  accessibility: "settings get secure enabled_accessibility_services",
  notificationListeners: "settings get secure enabled_notification_listeners",
  httpProxy: "settings get global http_proxy",
  alwaysOnVpn: "settings get secure always_on_vpn_app",
  battery: "dumpsys battery",
  settingsInstall: "dumpsys package com.android.settings | grep -m2 -E 'firstInstallTime|lastUpdateTime'",
  storage: "df -k /data | tail -1",
};

/**
 * Ejecuta todos los comandos con la función `run(cmd) => Promise<string>`.
 * Un comando que falla no frena el análisis: queda registrado como error.
 */
export async function collect(run, onProgress = () => {}) {
  const raw = {};
  const keys = Object.keys(COMMANDS);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    onProgress(i, keys.length, key);
    try {
      raw[key] = await run(COMMANDS[key]);
    } catch (err) {
      raw[key] = "";
      raw.__errors = raw.__errors || {};
      raw.__errors[key] = String(err && err.message ? err.message : err);
    }
  }
  onProgress(keys.length, keys.length, null);
  return raw;
}
