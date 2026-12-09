// Comandos que se ejecutan en el celular (como usuario "shell").
// Cada clave produce un texto crudo que luego interpreta evaluate.js.
// Todos son de solo lectura: no modifican nada en el equipo.
// El único uso de "su" es `su -c id`, que solo informa si el root se entrega
// sin pedir permiso; no ejecuta nada más con root.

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
  // Palabra completa: "ksu" aparece dentro de la opción "journal_checksum" de ext4.
  rootMounts: "grep -iE '(^|[^a-z0-9])(magisk|kernelsu|ksu|apatch)([^a-z0-9]|$)' /proc/mounts 2>/dev/null | head -5; true",
  // Procesos que corren con el contexto de seguridad de una herramienta de root.
  rootProcs: "ps -A -o LABEL,USER,NAME 2>/dev/null | grep -E '^u:r:(magisk|su|ksu|apatch):' ; true",
  // ¿El root se entrega por cable sin pedir permiso? Solo ejecuta `id`.
  suOpen: "command -v su >/dev/null 2>&1 && timeout 5 su -c id </dev/null 2>/dev/null; true",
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
