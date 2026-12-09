import { connectPhone, webUsbSupported, usbBlockedByPolicy, ConnectError } from "./adb-web.js";
import { collect } from "./commands.js";
import { evaluate } from "./evaluate.js";
import { countVisit, countEvent } from "./analytics.js";
import demoRaw from "../test/fixtures/a35-rooteado.json";

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const STATUS_TEXT = {
  choosing: "Elegí el celular en la ventana del navegador…",
  connecting: "Conectando…",
  handshake: "Hablando con el celular…",
  noresponse: "El celular no responde. Desenchufá el cable, desbloqueá el celular y volvé a enchufarlo. Si sigue igual, apagá y prendé <b>Depuración USB</b> en Opciones de desarrollador.",
  authorizing: "📱 Mirá la pantalla del celular: tocá <b>Permitir</b> en «¿Permitir depuración USB?»",
  nodialog: "¿No aparece el aviso? Si el celular estaba bloqueado cuando lo conectaste, el aviso puede quedar trabado y no vuelve a salir. Para destrabarlo: en el celular, <b>apagá y volvé a prender «Depuración USB»</b> en Opciones de desarrollador. Después, con la pantalla <b>desbloqueada</b>, desenchufá, volvé a enchufar y tocá «Conectar y analizar» otra vez.",
  ready: "Conectado. Analizando…",
};
// Pasos que se cuentan en las estadísticas anónimas (ver analytics.js).
const STATUS_EVENT = { authorizing: "paso-autorizar", noresponse: "aviso-no-responde", nodialog: "aviso-permiso-trabado" };
const STATUS_KIND = { authorizing: "action", noresponse: "error", nodialog: "error" };

const logDetails = (log) => (log && log.length ? `<details><summary>Detalle técnico</summary><code>${esc(log.join("\n"))}</code></details>` : "");

const ERROR_TEXT = {
  unsupported: "Este navegador no puede conectarse por USB. Abrí la página en <b>Chrome</b> o <b>Edge</b> (en computadora o en un celular Android). Safari, Firefox y iPhone no sirven.",
  cancelled: "No elegiste ningún dispositivo. Si el celular no aparecía en la lista, revisá el paso 1: la depuración USB tiene que estar activada y el cable tiene que ser de datos.",
  busy: "Otro programa está usando el celular (por ejemplo adb, Android Studio o Smart Switch). Cerralo, desenchufá el cable, volvé a enchufarlo y probá de nuevo.",
  auth: "El celular no autorizó la conexión. Desbloqueá la pantalla, desenchufá y volvé a enchufar el cable, y tocá <b>Permitir</b> cuando aparezca el aviso.",
  usb: "No se pudo abrir la conexión USB. Desenchufá y volvé a enchufar el cable y probá otra vez.",
  chooser: "El navegador no pudo mostrar los dispositivos USB.",
  policy: "El sitio donde está publicada esta página no le permite usar el USB. La herramienta funciona, pero hay que abrirla desde otra dirección.",
};

const LEVEL = {
  red: { icon: "✕", label: "Problema" },
  yellow: { icon: "!", label: "Atención" },
  info: { icon: "i", label: "Dato" },
  green: { icon: "✓", label: "Bien" },
};

const VERDICT = {
  red: { title: "No lo compres sin aclarar esto", text: "Encontramos problemas serios. Leé cada punto rojo y pedile explicaciones al vendedor." },
  yellow: { title: "Revisá estos puntos antes de comprar", text: "No hay nada grave a la vista, pero hay cosas que conviene aclarar o tener en cuenta en el precio." },
  green: { title: "No encontramos nada raro", text: "Pasó todos los chequeos. Igual verificá el IMEI abajo antes de pagar." },
};

let session = null;
let lastReport = null;

function setStatus(html, kind = "info") {
  const el = $("#status");
  el.className = `status status-${kind}`;
  el.innerHTML = html;
  el.hidden = !html;
}

function setProgress(i, total) {
  const bar = $("#progress");
  bar.hidden = i >= total;
  bar.querySelector("span").style.width = `${Math.round((i / total) * 100)}%`;
}

async function analyze() {
  $("#analyze").disabled = true;
  $("#results").hidden = true;
  try {
    countEvent("paso-conectar");
    session = await connectPhone((s, log) => {
      const ev = STATUS_EVENT[s];
      if (ev) countEvent(ev);
      setStatus(STATUS_TEXT[s] + (STATUS_KIND[s] === "error" ? logDetails(log) : ""), STATUS_KIND[s] || "info");
    });
    countEvent("paso-conectado");
    const raw = await collect(session.run, (i, total) => setProgress(i, total));
    showResults(evaluate(raw), false);
    countEvent("paso-analisis-terminado");
    setStatus("");
  } catch (err) {
    const code = err instanceof ConnectError ? err.code : "usb";
    countEvent(`error-${code}`);
    setStatus(`${ERROR_TEXT[code] || ERROR_TEXT.usb}<details><summary>Detalle técnico</summary><code>${esc(err.message)}</code></details>`, "error");
    setProgress(1, 1);
  } finally {
    $("#analyze").disabled = false;
    if (session) {
      await session.close();
      session = null;
    }
  }
}

function deviceRows(d) {
  const rows = [
    ["Equipo", [d.brand && d.brand[0].toUpperCase() + d.brand.slice(1), d.name || d.model].filter(Boolean).join(" ") + (d.name && d.model ? ` (${d.model})` : "")],
    ["Android", d.android],
    ["Región", [d.region, d.salesCode].filter(Boolean).join(" · ")],
    ["Almacenamiento", d.storage ? `${d.storage.usedGB.toFixed(1)} GB usados de ${Math.round(d.storage.totalGB)} GB disponibles` : ""],
    ["Chip (SIM)", { ABSENT: "Sin chip", READY: "Chip detectado", LOADED: "Chip detectado" }[d.sim.split(",")[0]] || d.sim],
    ["Versión de sistema", d.build],
  ];
  return rows.filter(([, v]) => v).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
}

// Barra de batería de 60% a 100%: zona "conviene cambiarla" (debajo de 80),
// franja de lo normal para su edad y la marca del valor actual.
function meterHtml(m) {
  const MIN = 60, MAX = 100;
  const pos = (v) => `${((Math.min(Math.max(v, MIN), MAX) - MIN) / (MAX - MIN)) * 100}%`;
  return `
    <div class="meter" role="img" aria-label="Capacidad ${m.value}%${m.expected != null ? `; lo normal para su edad es ${m.expected}% o más` : ""}; debajo de ${m.replaceBelow}% conviene cambiarla">
      <div class="meter-track">
        <div class="meter-replace" style="width:${pos(m.replaceBelow)}"></div>
        ${m.expected != null ? `<div class="meter-normal" style="left:${pos(m.expected)};right:0"></div>` : ""}
        <div class="meter-mark" style="left:${pos(m.value)}"><span>${m.value}%</span></div>
      </div>
      <div class="meter-scale"><span>${MIN}%</span><span>${m.replaceBelow}%: cambiarla</span><span>100% nueva</span></div>
      <div class="meter-legend">${m.expected != null ? '<span><i class="sw-normal"></i>Normal para su edad</span>' : ""}<span><i class="sw-replace"></i>Conviene cambiarla</span></div>
    </div>`;
}

function showResults(report, demo) {
  lastReport = report;
  const v = VERDICT[report.verdict];
  $("#verdict").className = `verdict verdict-${report.verdict}`;
  $("#verdict").innerHTML = `
    <div class="verdict-light" aria-hidden="true"><i></i><i></i><i></i></div>
    <div>
      ${demo ? '<p class="demo-tag">Ejemplo: Samsung A35 rooteado</p>' : ""}
      <h2>${v.title}</h2>
      <p>${v.text}</p>
      <p class="counts">${report.counts.red} problema(s) · ${report.counts.yellow} punto(s) de atención</p>
    </div>`;
  $("#device").innerHTML = deviceRows(report.device);
  $("#findings").innerHTML = report.findings.map((f) => `
    <li class="finding finding-${f.level}">
      <span class="badge" title="${LEVEL[f.level].label}">${LEVEL[f.level].icon}</span>
      <div>
        <h3>${esc(f.title)}</h3>
        <p>${esc(f.detail)}</p>
        ${f.meter ? meterHtml(f.meter) : ""}
        ${f.action ? `<p class="action"><b>Qué hacer:</b> ${esc(f.action)}</p>` : ""}
      </div>
    </li>`).join("");
  const tampered = report.findings.some((f) => f.level === "red" && ["root", "tool", "hidden", "bootloader", "rom"].includes(f.id));
  $("#imei-warning").hidden = !tampered;
  $("#failed").hidden = !report.failed.length;
  $("#failed").textContent = report.failed.length ? `No se pudieron revisar: ${report.failed.join(", ")}.` : "";
  $("#results").hidden = false;
  $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
}

function reportText(r) {
  const d = r.device;
  const lines = [
    `Chequeo de celular usado — ${new Date().toLocaleString("es-AR")}`,
    `Equipo: ${d.brand} ${d.model} · Android ${d.android} · ${d.build}`,
    `Resultado: ${VERDICT[r.verdict].title}`,
    "",
    ...r.findings.map((f) => `[${LEVEL[f.level].label}] ${f.title}\n  ${f.detail}${f.action ? `\n  Qué hacer: ${f.action}` : ""}`),
  ];
  return lines.join("\n");
}

async function copyReport() {
  if (!lastReport) return;
  const btn = $("#copy");
  try {
    await navigator.clipboard.writeText(reportText(lastReport));
    btn.textContent = "Copiado ✓";
  } catch {
    btn.textContent = "No se pudo copiar";
  }
  setTimeout(() => (btn.textContent = "Copiar informe"), 2000);
}

function init() {
  if (!webUsbSupported()) {
    $("#analyze").disabled = true;
    setStatus(ERROR_TEXT.unsupported, "error");
    countEvent("error-unsupported");
  } else if (usbBlockedByPolicy()) {
    $("#analyze").disabled = true;
    setStatus(ERROR_TEXT.policy, "error");
    countEvent("error-policy");
  }
  $("#analyze").addEventListener("click", analyze);
  $("#demo").addEventListener("click", () => countEvent("ver-ejemplo"));
  $("#demo").addEventListener("click", () => showResults(evaluate(demoRaw, new Date("2026-12-04T17:40:00-03:00")), true));
  $("#copy").addEventListener("click", copyReport);
  $("#again").addEventListener("click", () => {
    $("#results").hidden = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  if (new URLSearchParams(location.search).has("demo")) $("#demo").click();
  countVisit();
}

init();
