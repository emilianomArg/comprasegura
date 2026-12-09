// Estadísticas anónimas con GoatCounter (https://www.goatcounter.com): sin cookies
// y sin guardar la IP. Lo único que se envía es:
//   - la visita: dirección de la página, sitio del que llegó, etiquetas de campaña
//     (utm_*), tamaño de pantalla y, por el propio pedido, navegador y sistema;
//   - el nombre de un paso o de un error de la herramienta, de una lista fija.
// NUNCA se envía nada del celular analizado: ni modelo, ni resultado, ni hallazgos.
// Cualquier cambio en este archivo se revisa con especial cuidado.

const ENDPOINT = "https://comprasegura.goatcounter.com/count";
const SITE = "comprasegura.dev.ar";

export const EVENTS = new Set([
  "paso-conectar",          // tocó «Conectar y analizar»
  "paso-autorizar",         // el celular está mostrando el aviso de permiso
  "paso-conectado",         // el celular autorizó la conexión
  "paso-analisis-terminado",
  "ver-ejemplo",
  "aviso-no-responde",      // el celular no contesta al conectar
  "aviso-permiso-trabado",  // no aparece el aviso de permiso
  "error-unsupported", "error-policy", "error-chooser", "error-cancelled",
  "error-busy", "error-usb", "error-auth",
]);

/** Deja solo las etiquetas de campaña (utm_*) de la dirección. */
export function campaignQuery(search = "") {
  const out = new URLSearchParams();
  for (const [k, v] of new URLSearchParams(search)) if (/^utm_[a-z]+$/.test(k)) out.append(k, v.slice(0, 100));
  const s = out.toString();
  return s ? `?${s}` : "";
}

function send(params) {
  if (typeof location === "undefined" || location.protocol !== "https:" || location.hostname !== SITE) return;
  const q = new URLSearchParams({
    ...params,
    s: `${screen.width},${screen.height},${window.devicePixelRatio || 1}`,
    rnd: Math.random().toString(36).slice(2),
  });
  new Image().src = `${ENDPOINT}?${q}`;
}

export function countVisit() {
  send({ p: location.pathname, t: document.title, r: document.referrer, q: campaignQuery(location.search) });
}

export function countEvent(name) {
  if (!EVENTS.has(name)) return;
  send({ p: name, t: name, e: "true" });
}
