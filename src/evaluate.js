// Interpreta las salidas crudas de commands.js y produce hallazgos en
// lenguaje simple. Es una función pura: no toca el celular ni el DOM,
// así se puede probar en Node con datos reales.

const DAY = 24 * 60 * 60 * 1000;

// Prefijos de paquetes de fabricantes y de Google: se consideran del sistema.
const SYSTEM_PREFIXES = [
  "android", "com.android.", "com.google.", "com.samsung.", "com.sec.",
  "com.miui.", "com.xiaomi.", "com.motorola.", "com.lenovo.", "com.oppo.",
  "com.coloros.", "com.oplus.", "com.heytap.", "com.huawei.", "com.hihonor.",
  "com.realme.", "com.vivo.", "com.transsion.", "com.nothing.", "com.oneplus.",
];

const TRUSTED_INSTALLERS = new Set([
  "com.android.vending", // Play Store
  "com.sec.android.app.samsungapps", // Galaxy Store
  "com.xiaomi.market", "com.xiaomi.mipicks", "com.huawei.appmarket",
  "com.heytap.market", "com.oppo.market", "com.amazon.venezia",
  "com.motorola.ccc.ota", "com.google.android.feedback",
]);

const ROOT_PACKAGES = {
  "com.topjohnwu.magisk": "Magisk",
  "io.github.huskydg.magisk": "Magisk (Delta)",
  "io.github.vvb2060.magisk": "Magisk (Alpha)",
  "me.weishu.kernelsu": "KernelSU",
  "com.rifsxd.ksunext": "KernelSU Next",
  "me.bmax.apatch": "APatch",
  "org.lsposed.manager": "LSPosed",
  "de.robv.android.xposed.installer": "Xposed",
  "eu.chainfire.supersu": "SuperSU",
  "com.koushikdutta.superuser": "Superuser",
  "com.kingroot.kinguser": "KingRoot",
  "com.noshufou.android.su": "Superuser",
};

const REMOTE_PACKAGES = {
  "com.teamviewer.teamviewer.market.mobile": "TeamViewer",
  "com.teamviewer.quicksupport.market": "TeamViewer QuickSupport",
  "com.teamviewer.host.market": "TeamViewer Host",
  "com.anydesk.anydeskandroid": "AnyDesk",
  "com.rustdesk.rustdesk": "RustDesk",
  "com.sand.airdroid": "AirDroid",
  "com.sand.airdroidbiz": "AirDroid Business",
  "com.sand.airmirror": "AirMirror",
  "com.realvnc.viewer.android": "VNC Viewer",
  "com.splashtop.streamer.csrs": "Splashtop",
};

// Administradores de dispositivo que vienen de fábrica.
const STOCK_ADMINS = [
  "com.samsung.android.kgclient/", // Knox Guard (Samsung)
  "com.google.android.gms/", // Encontrar mi dispositivo (Google)
  "com.samsung.android.fmm/", // SmartThings Find (Samsung)
  "com.samsung.klmsagent/",
  "com.samsung.android.knox.",
];

// Usuarios especiales de Samsung que no son "otra persona".
const KNOWN_EXTRA_USERS = { 95: "Dual Messenger", 150: "Carpeta Segura" };

export function parseProps(text = "") {
  const props = {};
  const re = /^\[([^\]]+)\]: \[([\s\S]*?)\]$/gm;
  let m;
  while ((m = re.exec(text))) props[m[1]] = m[2];
  return props;
}

const isSystemPkg = (pkg) =>
  SYSTEM_PREFIXES.some((p) => pkg === p || pkg.startsWith(p.endsWith(".") ? p : p + "."));

const splitComponents = (value = "") =>
  value
    .trim()
    .split(":")
    .map((s) => s.trim())
    .filter((s) => s && s !== "null");

const pkgOf = (component) => component.split("/")[0];

export function maskEmail(name = "") {
  const at = name.indexOf("@");
  if (at < 0) return name.length > 3 ? name.slice(0, 2) + "***" : "***";
  return name.slice(0, Math.min(2, at)) + "***" + name.slice(at);
}

function monthsBetween(from, to) {
  return (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());
}

function fmtDate(d) {
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });
}

function parseThirdPartyApps(text = "") {
  const apps = [];
  for (const line of text.split("\n")) {
    const m = line.trim().match(/^package:(.*)=([^=\s]+)\s+installer=(\S+)/);
    if (m) apps.push({ path: m[1], pkg: m[2], installer: m[3] });
  }
  return apps;
}

function parseAccounts(text = "") {
  const seen = new Map();
  const re = /Account \{name=([^,]+), type=([^}]+)\}/g;
  let m;
  while ((m = re.exec(text))) seen.set(m[1] + "|" + m[2], { name: m[1], type: m[2] });
  const countMatch = text.match(/Accounts:\s*(\d+)/);
  return { list: [...seen.values()], count: countMatch ? Number(countMatch[1]) : seen.size };
}

function parseDevicePolicy(text = "") {
  const admins = new Set();
  const re = /^ {4}([\w.]+\/[\w.$]+):\s*$/gm;
  let m;
  while ((m = re.exec(text))) admins.add(m[1]);
  const owner = text.match(/Device Owner:\s*\n\s*admin=ComponentInfo\{([^}]+)\}/);
  const profiles = [];
  const pre = /Profile Owner \(User (\d+)\):\s*\n\s*admin=ComponentInfo\{([^}]+)\}/g;
  while ((m = pre.exec(text))) profiles.push({ user: Number(m[1]), admin: m[2] });
  return { admins: [...admins], deviceOwner: owner ? owner[1] : null, profileOwners: profiles };
}

function parseUsers(text = "") {
  const users = [];
  const re = /UserInfo\{(\d+):([^:}]*):/g;
  let m;
  while ((m = re.exec(text))) users.push({ id: Number(m[1]), name: m[2] });
  return users;
}

function parseBattery(text = "") {
  const num = (re) => {
    const m = text.match(re);
    return m ? Number(m[1]) : null;
  };
  return {
    health: num(/^\s*health:\s*(\d+)/m),
    level: num(/^\s*level:\s*(\d+)/m),
    asoc: num(/mSavedBatteryAsoc:\s*\[(\d+)\]/),
    usage: num(/mSavedBatteryUsage:\s*\[(\d+)\]/),
  };
}

function parseResets(historyText = "", settingsInstall = "") {
  const resets = [];
  for (const line of historyText.split("\n")) {
    const m = line.match(/factory_reset[^,]*,(\d{9,})/);
    if (m) resets.push(new Date(Number(m[1]) * 1000));
  }
  const fi = settingsInstall.match(/firstInstallTime=(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})/);
  const firstBoot = fi ? new Date(`${fi[1]}T${fi[2]}`) : null;
  return { resets, firstBoot };
}

/**
 * @param {Record<string,string>} raw  salidas de collect()
 * @param {Date} now  fecha de referencia (la de la compu, no la del celular)
 */
export function evaluate(raw, now = new Date()) {
  const p = parseProps(raw.props);
  const findings = [];
  const add = (level, id, title, detail, action) => findings.push({ level, id, title, detail, action });
  const isSamsung = /samsung/i.test(p["ro.product.manufacturer"] || p["ro.product.brand"] || "");

  // ---------- Integridad del sistema ----------
  const flashLocked = p["ro.boot.flash.locked"];
  const vbState = (p["ro.boot.verifiedbootstate"] || "").toLowerCase();
  const vbmeta = p["ro.boot.vbmeta.device_state"];
  const unlocked = flashLocked === "0" || vbmeta === "unlocked" || ["orange", "yellow", "red"].includes(vbState);
  if (unlocked) {
    add("red", "bootloader", "El bootloader está desbloqueado",
      "El sistema no verifica que no haya sido alterado al arrancar. Alguien pudo instalarle software modificado, y suele usarse para saltear bloqueos de cuenta, de financiera o de compañía.",
      "Pedile al vendedor que te explique por qué. Si no hay una razón clara, no lo compres.");
  } else if (flashLocked === "1" || vbState === "green") {
    add("green", "bootloader", "Bootloader bloqueado y sistema verificado", "El sistema original arranca sin modificaciones.");
  } else {
    add("info", "bootloader", "No se pudo leer el estado del bootloader", "Este modelo no informa ese dato.");
  }

  const customRom = p["ro.build.tags"] === "test-keys" || (p["ro.build.type"] && p["ro.build.type"] !== "user") || p["ro.debuggable"] === "1";
  if (customRom) {
    add("red", "rom", "El sistema operativo no es el oficial",
      `Tiene un sistema modificado o de pruebas (tipo: ${p["ro.build.type"] || "?"}, firmas: ${p["ro.build.tags"] || "?"}).`,
      "Un sistema no oficial puede no recibir parches y traer cosas instaladas. Evitalo.");
  }

  // ---------- Root ----------
  const suPaths = (raw.su || "").split("\n").map((s) => s.trim()).filter(Boolean);
  const mounts = (raw.rootMounts || "").trim();
  const allPkgs = new Set((raw.allApps || "").split("\n").map((l) => l.replace(/^package:/, "").trim()).filter(Boolean));
  const rootApps = [...allPkgs].filter((pk) => ROOT_PACKAGES[pk]).map((pk) => ROOT_PACKAGES[pk]);
  if (suPaths.length || mounts || rootApps.length) {
    const what = [
      suPaths.length && `comando "su" en ${[...new Set(suPaths)].join(", ")}`,
      mounts && "rastros de Magisk/KernelSU en el sistema",
      rootApps.length && `apps de root: ${rootApps.join(", ")}`,
    ].filter(Boolean).join("; ");
    add("red", "root", "El celular está rooteado",
      `Encontré: ${what}. Con root, cualquier app a la que se le dé permiso controla todo el equipo, y los bancos y billeteras suelen no funcionar.`,
      "Un celular rooteado no es seguro para uso diario. Si lo comprás, hay que reinstalarle el sistema oficial.");
  } else {
    add("green", "root", "No se encontraron señales de root", "No hay comando su ni apps de root conocidas.");
  }

  // ---------- Samsung ----------
  if (isSamsung) {
    if (p["ro.boot.warranty_bit"] === "1" || p["ro.warranty_bit"] === "1") {
      add("yellow", "knox", "Knox marcado como alterado (permanente)",
        "En algún momento se le instaló software no oficial. Samsung Wallet, Carpeta Segura y algunas apps de bancos pueden no funcionar nunca más, aunque se reinstale el sistema.",
        "Es una marca que no se puede borrar: tenelo en cuenta en el precio.");
    } else if (p["ro.boot.warranty_bit"] === "0") {
      add("green", "knox", "Knox intacto", "Nunca se le instaló software no oficial.");
    }
    const kg = p["knox.kg.state"];
    if (kg && /lock/i.test(kg)) {
      add("red", "kg", "Bloqueado por Knox Guard",
        "Samsung tiene el equipo bloqueado de forma remota (financiera, compañía o reporte).",
        "No lo compres.");
    } else if (kg && /^active$/i.test(kg)) {
      add("yellow", "kg", "Controlado por Knox Guard",
        "El equipo está registrado en un sistema de control remoto de Samsung, típico de celulares financiados en cuotas. Si se dejan de pagar, lo pueden bloquear.",
        "Pedile al vendedor el comprobante de que está pago o liberado.");
    }
  }
  if (p["sys.oem_unlock_allowed"] === "1") {
    add("yellow", "oem", "Desbloqueo OEM habilitado",
      "Está activada la opción que permite desbloquear el bootloader. No es grave por sí sola, pero no es lo habitual.",
      "Desactivala en Opciones de desarrollador.");
  }

  // ---------- Restauración reciente ----------
  const { resets, firstBoot } = parseResets(raw.bootHistory, raw.settingsInstall);
  const lastReset = resets.sort((a, b) => b - a)[0] || firstBoot;
  const recentReset = lastReset && now - lastReset < 30 * DAY && now - lastReset > -DAY;
  if (lastReset) {
    const txt = `La última restauración de fábrica fue el ${fmtDate(lastReset)}.`;
    if (recentReset && (unlocked || suPaths.length || rootApps.length)) {
      add("red", "pattern", "Patrón típico de un bloqueo salteado",
        `${txt} Que se haya restaurado hace poco y además esté desbloqueado o rooteado es la combinación que se ve en equipos a los que se les salteó un bloqueo (cuenta anterior, financiera o denuncia). No prueba que sea robado, pero es una señal fuerte.`,
        "No lo restaures de fábrica para probar: puede quedar bloqueado. Si ya lo compraste, llevalo a un service oficial con el comprobante.");
    } else {
      add("info", "reset", recentReset ? "Restaurado de fábrica hace poco" : "Fecha de la última restauración",
        `${txt} En un celular usado a la venta es normal.`);
    }
  }

  // ---------- Cuentas ----------
  const acc = parseAccounts(raw.accounts);
  if (acc.count > 0) {
    const lst = acc.list.map((a) => `${maskEmail(a.name)} (${a.type})`).join(", ");
    add("red", "accounts", `Tiene ${acc.count} cuenta(s) cargada(s)`,
      `${lst || "Cuentas sin detalle"}. Si alguna es del dueño anterior, esa persona puede ubicar, bloquear o borrar el celular a distancia, y después de una restauración te va a pedir su contraseña.`,
      "Si alguna no es tuya, que el vendedor la quite delante tuyo antes de pagar.");
  } else if (raw.accounts) {
    add("green", "accounts", "No hay cuentas cargadas", "Nadie puede bloquearlo a distancia con una cuenta del equipo.");
  }

  // ---------- Administración remota ----------
  const dp = parseDevicePolicy(raw.devicePolicy);
  if (dp.deviceOwner) {
    add("red", "owner", "El celular está administrado por una empresa",
      `Tiene un "propietario del dispositivo" (${pkgOf(dp.deviceOwner)}), que puede controlarlo, instalar apps y ver datos.`,
      "Un celular corporativo o financiado no debería venderse así. No lo compres.");
  }
  for (const po of dp.profileOwners) {
    add("yellow", "profile", "Tiene un perfil de trabajo",
      `El usuario ${po.user} está administrado por ${pkgOf(po.admin)}.`,
      "Pedí que lo eliminen antes de comprarlo.");
  }
  const extraAdmins = dp.admins.filter((a) => !STOCK_ADMINS.some((s) => a.startsWith(s)));
  if (extraAdmins.length) {
    add("yellow", "admins", "Apps con permisos de administrador",
      `${extraAdmins.map(pkgOf).join(", ")} puede(n) bloquear la pantalla, borrar el equipo o impedir que la desinstales.`,
      "Si no sabés qué es, quitale el permiso en Ajustes > Seguridad > Apps de administración del dispositivo y desinstalala.");
  } else if (!dp.deviceOwner && raw.devicePolicy) {
    add("green", "admins", "Sin administradores extra", "Solo los que vienen de fábrica.");
  }

  // ---------- Usuarios ----------
  const users = parseUsers(raw.users);
  const strangeUsers = users.filter((u) => u.id !== 0 && !KNOWN_EXTRA_USERS[u.id] && !dp.profileOwners.some((po) => po.user === u.id));
  if (strangeUsers.length) {
    add("yellow", "users", "Hay otros usuarios en el celular",
      `Usuarios: ${strangeUsers.map((u) => u.name || `#${u.id}`).join(", ")}. Pueden guardar apps y datos que no ves desde el usuario principal.`,
      "Pedí que los eliminen (Ajustes > Cuentas > Usuarios).");
  }

  // ---------- Apps peligrosas ----------
  const acc11y = splitComponents(raw.accessibility).filter((c) => !isSystemPkg(pkgOf(c)));
  if (acc11y.length) {
    add("red", "a11y", "Apps que pueden ver y controlar la pantalla",
      `${acc11y.map(pkgOf).join(", ")} tiene(n) el servicio de accesibilidad activado: pueden leer todo lo que aparece en pantalla y tocar por vos. Así funcionan las apps espía.`,
      "Si no las instalaste vos, desactivalas en Ajustes > Accesibilidad y desinstalalas.");
  } else {
    add("green", "a11y", "Sin apps que controlen la pantalla", "No hay servicios de accesibilidad de terceros activos.");
  }
  const notif = splitComponents(raw.notificationListeners).filter((c) => !isSystemPkg(pkgOf(c)));
  if (notif.length) {
    add("yellow", "notif", "Apps que leen tus notificaciones",
      `${notif.map(pkgOf).join(", ")} puede(n) leer mensajes y códigos que llegan como notificación.`,
      "Revisá en Ajustes > Notificaciones > Acceso a notificaciones.");
  }

  const apps = parseThirdPartyApps(raw.thirdPartyApps);
  const sideloaded = apps.filter((a) => !TRUSTED_INSTALLERS.has(a.installer) && !/preload/i.test(a.path));
  if (sideloaded.length) {
    add("yellow", "sideload", `${sideloaded.length} app(s) instalada(s) fuera de la tienda`,
      `${sideloaded.map((a) => a.pkg).join(", ")}. No pasaron por los controles de Play Store o Galaxy Store.`,
      "Si no sabés qué son, desinstalalas.");
  } else if (raw.thirdPartyApps !== undefined) {
    add("green", "sideload", "Todas las apps vienen de tiendas oficiales", `${apps.length} app(s) de terceros revisada(s).`);
  }
  const remote = [...allPkgs].filter((pk) => REMOTE_PACKAGES[pk]).map((pk) => REMOTE_PACKAGES[pk]);
  if (remote.length) {
    add("yellow", "remote", "Apps de control remoto instaladas",
      `${remote.join(", ")} permite(n) manejar el celular desde otro equipo.`,
      "Si no las vas a usar, desinstalalas.");
  }

  // ---------- Red ----------
  const proxy = (raw.httpProxy || "").trim();
  if (proxy && proxy !== "null" && proxy !== ":0") {
    add("red", "proxy", "Tiene un proxy configurado",
      `Todo el tráfico web pasa por ${proxy}, que podría espiarlo.`,
      "Quitalo desde la configuración de la red Wi-Fi o restaurá los ajustes de red.");
  }
  const vpn = (raw.alwaysOnVpn || "").trim();
  if (vpn && vpn !== "null") {
    add("yellow", "vpn", "VPN siempre activa", `La app ${vpn} recibe todo el tráfico del celular.`, "Si no la configuraste vos, desactivala.");
  }

  // ---------- Parches de seguridad ----------
  const patch = p["ro.build.version.security_patch"];
  if (patch && /^\d{4}-\d{2}-\d{2}$/.test(patch)) {
    const d = new Date(patch + "T12:00:00");
    const months = monthsBetween(d, now);
    const t = `Último parche de seguridad: ${fmtDate(d)} (hace ${months} ${months === 1 ? "mes" : "meses"}).`;
    if (months > 12) add("red", "patch", "Seguridad muy desactualizada", `${t} Tiene fallas conocidas que se pueden aprovechar.`, "Buscá actualizaciones en Ajustes > Actualización de software. Si no hay, el modelo ya no tiene soporte.");
    else if (months > 4) add("yellow", "patch", "Seguridad algo desactualizada", t, "Actualizalo apenas lo tengas.");
    else add("green", "patch", "Parches de seguridad al día", t);
  }

  // ---------- Batería ----------
  const bat = parseBattery(raw.battery);
  if (bat.health !== null && bat.health !== 2) {
    add("red", "battery", "La batería informa un problema", `Estado reportado: código ${bat.health} (debería ser "bueno").`, "Probablemente haya que cambiarla.");
  } else if (bat.asoc !== null) {
    const cycles = bat.usage !== null ? Math.round(bat.usage / 100) : null;
    const t = `Capacidad: ${bat.asoc}% de la original${cycles !== null ? `, unos ${cycles} ciclos de carga` : ""}.`;
    if (bat.asoc < 80) add("red", "battery", "Batería gastada", t, "Va a durar bastante menos que una nueva: tenelo en cuenta en el precio.");
    else if (bat.asoc < 90) add("yellow", "battery", "Batería con desgaste", t);
    else add("green", "battery", "Batería en buen estado", t);
  } else if (bat.health === 2) {
    add("green", "battery", "Batería sin problemas reportados", "Este modelo no informa el porcentaje de capacidad.");
  }

  // ---------- Datos del equipo ----------
  let storage = null;
  const st = (raw.storage || "").trim().split(/\s+/);
  if (st.length >= 4 && /^\d+$/.test(st[1])) {
    storage = { totalGB: Number(st[1]) / 1048576, usedGB: Number(st[2]) / 1048576 };
  }
  const device = {
    brand: p["ro.product.brand"] || p["ro.product.manufacturer"] || "",
    model: p["ro.product.model"] || "",
    name: p["ro.product.marketname"] || p["ro.product.vendor.marketname"] || "",
    android: p["ro.build.version.release"] || "",
    build: p["ro.build.display.id"] || "",
    patch: patch || "",
    region: p["ro.csc.country_code"] || p["ro.product.locale"] || "",
    salesCode: p["ro.csc.sales_code"] || "",
    sim: p["gsm.sim.state"] || "",
    storage,
  };

  const order = { red: 0, yellow: 1, info: 2, green: 3 };
  findings.sort((a, b) => order[a.level] - order[b.level]);
  const reds = findings.filter((f) => f.level === "red").length;
  const yellows = findings.filter((f) => f.level === "yellow").length;
  const verdict = reds ? "red" : yellows ? "yellow" : "green";
  const failed = Object.keys(raw.__errors || {});
  return { device, findings, verdict, counts: { red: reds, yellow: yellows }, failed };
}
