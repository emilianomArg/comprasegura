import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { evaluate, parseProps, maskEmail } from "../src/evaluate.js";

const a35 = JSON.parse(readFileSync(new URL("./fixtures/a35-rooteado.json", import.meta.url)));
const a35Original = JSON.parse(readFileSync(new URL("./fixtures/a35-original.json", import.meta.url)));
const NOW = new Date("2026-12-04T17:40:00-03:00");
const ids = (r, level) => r.findings.filter((f) => f.level === level).map((f) => f.id).sort();

test("A35 rooteado: veredicto rojo con los hallazgos esperados", () => {
  const r = evaluate(a35, NOW);
  assert.equal(r.verdict, "red");
  assert.deepEqual(ids(r, "red"), ["bootloader", "kg", "pattern", "root"]);
  assert.deepEqual(ids(r, "yellow"), ["knox", "patch"]);
  assert.ok(ids(r, "green").includes("accounts"));
  assert.ok(ids(r, "green").includes("sideload"), "el stub preinstalado de Facebook no cuenta como fuera de tienda");
  assert.equal(r.device.model, "SM-A356E");
  assert.match(r.findings.find((f) => f.id === "battery").detail, /383 ciclos/);
});

test("Equipo limpio: verde", () => {
  const clean = {
    ...a35,
    props: "[ro.product.brand]: [samsung]\n[ro.product.model]: [SM-A356E]\n[ro.build.version.security_patch]: [2026-11-01]\n[ro.build.type]: [user]\n[ro.build.tags]: [release-keys]\n[ro.boot.flash.locked]: [1]\n[ro.boot.verifiedbootstate]: [green]\n[ro.boot.warranty_bit]: [0]",
    su: "", bootHistory: "", settingsInstall: "",
    thirdPartyApps: "package:/data/app/~~ab==/com.whatsapp-cd==/base.apk=com.whatsapp  installer=com.android.vending\n",
  };
  const r = evaluate(clean, NOW);
  assert.equal(r.verdict, "green", JSON.stringify(r.findings.filter((f) => f.level !== "green"), null, 1));
});

test("Cuenta ajena, admin raro, accesibilidad, proxy y app fuera de tienda", () => {
  const r = evaluate({
    ...a35,
    accounts: "  Accounts: 1\n    Account {name=juanperez@gmail.com, type=com.google}\n",
    devicePolicy: a35.devicePolicy + "    com.espia.app/.Admin:\n",
    accessibility: "com.espia.app/com.espia.app.Svc\n",
    httpProxy: "10.0.0.5:8080\n",
    thirdPartyApps: "package:/data/app/~~x==/com.espia.app-y==/base.apk=com.espia.app  installer=com.google.android.packageinstaller\n",
  }, NOW);
  const yellow = ids(r, "yellow");
  for (const id of ["accounts", "a11y", "proxy"]) assert.ok(yellow.includes(id), id);
  assert.ok(ids(r, "yellow").includes("admins"));
  assert.ok(ids(r, "yellow").includes("sideload"));
  assert.match(r.findings.find((f) => f.id === "accounts").detail, /ju\*\*\*@gmail\.com/);
  assert.doesNotMatch(JSON.stringify(r), /juanperez/);
});

test("Herramienta de servicio técnico (Chimera), programa oculto y root abierto", () => {
  const r = evaluate({
    ...a35,
    props: a35.props + "\n[ro.chimera.ramdisk]: [true]\n[init.svc.chimerad]: [running]",
    rootProcs: "u:r:magisk:s0                  root         magiskd\nu:r:magisk:s0                  root         chimerad\nu:r:magisk:s0                  root         sh\nu:r:magisk:s0                  root         netspy\n",
    suOpen: "uid=0(root) gid=0(root) groups=0(root) context=u:r:magisk:s0\n",
  }, NOW);
  const red = ids(r, "red");
  for (const id of ["tool", "hidden", "root", "kg"]) assert.ok(red.includes(id), id);
  assert.match(r.findings.find((f) => f.id === "tool").title, /Chimera/);
  const hidden = r.findings.find((f) => f.id === "hidden").detail;
  assert.match(hidden, /netspy/);
  assert.doesNotMatch(hidden, /chimerad|magiskd|\bsh\b/, "chimerad ya está en 'tool'; magiskd y sh son de la herramienta de root");
  assert.match(r.findings.find((f) => f.id === "root").detail, /root está abierto/);
});

test("Propiedades legítimas de Samsung con 'chimera' no disparan alarmas", () => {
  const clean = {
    ...a35,
    props: "[ro.product.brand]: [samsung]\n[ro.boot.flash.locked]: [1]\n[ro.boot.verifiedbootstate]: [green]\n[debug.chimera]: [0000]\n[persist.config.chimera.enable]: [true]\n[ro.slmk.chimera_strategy_8gb]: [2150,24,10,2550]\n[knox.kg.state]: [Checking]",
    su: "", rootProcs: "", suOpen: "", bootHistory: "", settingsInstall: "",
  };
  const r = evaluate(clean, NOW);
  for (const id of ["tool", "hidden", "kg", "root"]) assert.ok(!ids(r, "red").includes(id), id);
});

test("parseProps soporta valores de varias líneas", () => {
  const p = parseProps(a35.props);
  assert.match(p["persist.sys.boot.reason.history"], /factory_reset/);
  assert.equal(p["ro.product.model"], "SM-A356E");
  assert.equal(maskEmail("a@b.com"), "a***@b.com");
});

test("A35 original: \"journal_checksum\" en los montajes no cuenta como root", () => {
  const r = evaluate(a35Original, new Date("2026-12-09T17:40:00-03:00"));
  assert.ok(a35Original.rootMounts.includes("journal_checksum"), "el fixture trae el caso real");
  assert.ok(ids(r, "green").includes("root"));
  assert.ok(ids(r, "green").includes("bootloader"));
  assert.ok(ids(r, "green").includes("knox"));
  assert.ok(!ids(r, "red").includes("root"));
});

test("Montajes de Magisk o KernelSU sí cuentan como root", () => {
  for (const line of ["magisk /debug_ramdisk/.magisk/mirror tmpfs rw 0 0", "KSU /system/bin overlay rw 0 0"]) {
    const r = evaluate({ ...a35Original, rootMounts: line }, NOW);
    assert.ok(ids(r, "red").includes("root"), line);
  }
});

test("Parche: muestra la fecha y avisa si hay una actualización esperando", () => {
  const r = evaluate(a35Original, new Date("2026-12-09T17:40:00-03:00"));
  const f = r.findings.find((x) => x.id === "patch");
  assert.equal(f.level, "yellow");
  assert.equal(f.title, "Tiene una actualización de seguridad sin instalar");
  assert.match(f.detail, /Parche de seguridad instalado: 5 de abril de 2026 \(hace 8 meses\)/);
  assert.match(f.detail, /actualización esperando para instalarse desde el 9 de diciembre de 2026/);
  assert.match(f.action, /Actualización de software/);
});

test("Parche: sin actualización pendiente sugiere buscarla, y si está modificado explica que no se puede", () => {
  const sinPendiente = { ...a35Original, devicePolicy: "" };
  const f = evaluate(sinPendiente, new Date("2026-12-09T17:40:00-03:00")).findings.find((x) => x.id === "patch");
  assert.equal(f.title, "Seguridad algo desactualizada");
  assert.match(f.action, /ver si hay una disponible/);
  const g = evaluate(a35, NOW).findings.find((x) => x.id === "patch");
  assert.equal(g.level, "yellow");
  assert.match(g.action, /sistema modificado/);
});

test("Semáforo: A35 original con cuenta, parche viejo y batería normal da amarillo, no rojo", () => {
  const r = evaluate(a35Original, new Date("2026-12-09T17:40:00-03:00"));
  assert.equal(r.verdict, "yellow");
  assert.deepEqual(ids(r, "red"), []);
  assert.deepEqual(ids(r, "yellow"), ["accounts", "patch"]);
});

const conBateria = (asoc, cycles, firstUse) => ({
  ...a35Original,
  battery: `  health: 2\n  mSavedBatteryAsoc: [${asoc}]\n  mSavedBatteryUsage: [${cycles * 100}]\n  battery FirstUseDate: [${firstUse}]\n`,
});
const bateria = (raw) => evaluate(raw, new Date("2026-12-09T17:40:00-03:00")).findings.find((f) => f.id === "battery");

test("Batería: se compara con lo normal para su edad", () => {
  const normal = bateria(a35Original);
  assert.equal(normal.level, "green");
  assert.equal(normal.title, "Batería normal para su edad");
  assert.match(normal.detail, /89% .*2 años de uso.*447 ciclos.*lo normal es 86% o más/);
  assert.deepEqual(normal.meter, { value: 89, expected: 86, replaceBelow: 80 });

  const gastadaParaSuEdad = bateria(conBateria(84, 300, "20251201"));
  assert.equal(gastadaParaSuEdad.level, "yellow");
  assert.equal(gastadaParaSuEdad.title, "Batería más gastada de lo normal para su edad");
});

test("Batería: debajo de 80% es amarillo aunque sea normal para su edad", () => {
  const vieja = bateria(conBateria(75, 900, "20221201"));
  assert.equal(vieja.level, "yellow");
  assert.equal(vieja.title, "Conviene cambiar la batería");
  assert.match(vieja.detail, /Es normal para su edad, pero ya rinde bastante menos/);
  assert.match(vieja.action, /precio/);
});

test("Batería: sin fecha de primer uso no compara por edad", () => {
  const sinFecha = bateria({ ...a35Original, battery: "  health: 2\n  mSavedBatteryAsoc: [92]\n" });
  assert.equal(sinFecha.level, "green");
  assert.equal(sinFecha.title, "Batería en buen estado");
  assert.equal(sinFecha.meter.expected, null);
});

test("Estadísticas: solo etiquetas de campaña y eventos de la lista", async () => {
  const { campaignQuery, EVENTS } = await import("../src/analytics.js");
  assert.equal(campaignQuery("?demo&utm_source=devsarg&x=1"), "?utm_source=devsarg");
  assert.equal(campaignQuery("?demo"), "");
  for (const e of EVENTS) assert.match(e, /^(paso|error|aviso|ver)-[a-z-]+$/, "nombres fijos, sin datos del celular");
});
