// Conexión al celular por WebUSB usando Tango ADB.
// La clave RSA que identifica a esta página se guarda en el navegador
// (IndexedDB); el celular pide autorizarla la primera vez.

import { Adb, AdbDaemonTransport } from "@yume-chan/adb";
import { AdbDaemonWebUsbDeviceManager, AdbDaemonWebUsbDevice } from "@yume-chan/adb-daemon-webusb";
import AdbWebCredentialStore from "@yume-chan/adb-credential-web";

export class ConnectError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function webUsbSupported() {
  return typeof navigator !== "undefined" && "usb" in navigator && !!AdbDaemonWebUsbDeviceManager.BROWSER;
}

/** true si la página está dentro de un marco que no le permite usar USB. */
export function usbBlockedByPolicy() {
  const pp = typeof document !== "undefined" && (document.permissionsPolicy || document.featurePolicy);
  try {
    return !!(pp && pp.allowsFeature && !pp.allowsFeature("usb"));
  } catch {
    return false;
  }
}

const CMD = { 0x48545541: "AUTH", 0x4e584e43: "CNXN", 0x45534c43: "CLSE", 0x59414b4f: "OKAY", 0x4e45504f: "OPEN", 0x45545257: "WRTE" };
const AUTH_ARG = { 1: "token", 2: "firma", 3: "clave pública" };
const NO_RESPONSE_MS = 5000;
const NO_DIALOG_MS = 25000;

/**
 * Envuelve la conexión para registrar el saludo ADB y avisar en qué paso se traba:
 * "noresponse" si el celular no contesta, "authorizing" cuando ya se mandó la clave
 * (recién ahí aparece el aviso en el celular) y "nodialog" si no se aceptó a tiempo.
 * Pasado el saludo deja de registrar.
 */
function traceConnection(connection, onStatus) {
  const t0 = performance.now();
  const log = [];
  let active = true;
  let timer = null;
  const note = (dir, p) => {
    if (!active) return;
    const name = CMD[p.command] || `0x${p.command.toString(16)}`;
    const extra = p.command === 0x48545541 ? ` (${AUTH_ARG[p.arg0] || p.arg0})` : "";
    log.push(`${Math.round(performance.now() - t0)} ms ${dir} ${name}${extra}`);
  };
  const arm = (ms, status) => {
    clearTimeout(timer);
    timer = setTimeout(() => active && onStatus(status, log), ms);
  };

  const readable = connection.readable.pipeThrough(new TransformStream({
    transform(packet, ctrl) {
      note("←", packet);
      if (active) {
        clearTimeout(timer);
        onStatus("handshake", log);
      }
      ctrl.enqueue(packet);
    },
  }));

  const outgoing = new TransformStream({
    transform(chunk, ctrl) {
      const p = chunk.value ?? chunk;
      note("→", p);
      if (active && p.command === 0x4e584e43) arm(NO_RESPONSE_MS, "noresponse");
      if (active && p.command === 0x48545541 && p.arg0 === 3) {
        onStatus("authorizing", log);
        arm(NO_DIALOG_MS, "nodialog");
      }
      ctrl.enqueue(chunk);
    },
  });
  outgoing.readable.pipeTo(connection.writable).catch(() => {});

  return {
    connection: { readable, writable: outgoing.writable },
    log,
    stop() {
      active = false;
      clearTimeout(timer);
    },
  };
}

/**
 * Abre el selector de dispositivos del navegador y se conecta.
 * `onStatus(code, log?)` informa: "choosing" | "connecting" | "handshake" | "noresponse"
 * | "authorizing" | "nodialog" | "ready".
 */
export async function connectPhone(onStatus = () => {}) {
  if (!webUsbSupported()) throw new ConnectError("unsupported", "Este navegador no puede conectarse por USB.");
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER;

  // Si hay exactamente un celular conectado que el navegador ya autorizó, se usa directo.
  let device;
  const known = await manager.getDevices().catch(() => []);
  if (known.length === 1) device = known[0];
  else onStatus("choosing");
  if (!device) try {
    device = await manager.requestDevice();
  } catch (err) {
    const blocked = err?.name === "SecurityError" || /permissions? policy|disallowed/i.test(String(err?.message));
    throw new ConnectError(blocked ? "policy" : "chooser", String(err?.message || err));
  }
  if (!device) throw new ConnectError("cancelled", "No elegiste ningún dispositivo.");

  onStatus("connecting");
  let connection;
  try {
    connection = await device.connect();
  } catch (err) {
    if (err instanceof AdbDaemonWebUsbDevice.DeviceBusyError) {
      throw new ConnectError("busy", "Otro programa está usando el celular.");
    }
    throw new ConnectError("usb", String(err?.message || err));
  }

  onStatus("handshake");
  const trace = traceConnection(connection, onStatus);
  const credentialStore = new AdbWebCredentialStore("Compra Segura");
  let transport;
  try {
    transport = await AdbDaemonTransport.authenticate({ serial: device.serial, connection: trace.connection, credentialStore });
  } catch (err) {
    trace.stop();
    throw new ConnectError("auth", `${err?.message || err}\n${trace.log.join("\n")}`);
  }
  trace.stop();
  const adb = new Adb(transport);
  onStatus("ready");

  const run = (cmd) => adb.subprocess.noneProtocol.spawnWaitText(cmd);
  return {
    serial: device.serial,
    name: device.name,
    run,
    disconnected: adb.disconnected,
    close: () => adb.close().catch(() => {}),
  };
}
