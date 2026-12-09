# Compra Segura

**Revisá un celular Android usado antes de comprarlo, desde el navegador.**

👉 **https://comprasegura.dev.ar**

Conectás el celular por cable a una compu o a otro Android con Chrome. En un minuto la página te dice si está modificado (root, bootloader abierto), bloqueado por su dueño anterior, con cuentas ajenas, con apps que permiten espiarlo o controlarlo, con la batería gastada o sin actualizaciones de seguridad.

Todo se analiza **en tu navegador**: no hay servidor y los datos del celular revisado no se envían a ningún lado.

### Estadísticas anónimas

Para saber cuánta gente usa la herramienta y dónde se traba, la página cuenta visitas y pasos con [GoatCounter](https://www.goatcounter.com), sin cookies y sin guardar la IP. Se registra: de qué sitio llegó la persona, navegador, sistema, tamaño de pantalla, país aproximado y eventos de una lista fija (tocó conectar, autorizó, terminó el análisis, tipo de error). **Nunca** se envía el modelo, el resultado ni ningún dato del celular revisado. El código está en [`src/analytics.js`](src/analytics.js) y solo cuenta en https://comprasegura.dev.ar, no al probar en local.

## Cómo se usa

1. En el celular a revisar, activá **Opciones de desarrollador** y **Depuración USB**. En Samsung, desactivá también el **Bloqueador automático**.
2. Abrí https://comprasegura.dev.ar en Chrome o Edge, en una compu o en otro Android.
3. Conectá el celular, tocá **Conectar y analizar** y aceptá el aviso **«¿Permitir depuración USB?»** en el celular.
4. Al terminar, desactivá la depuración USB.

### Problemas frecuentes

- **No aparece el aviso para permitir la depuración.** Si el celular estaba bloqueado cuando se conectó, Samsung puede dejar el aviso trabado. Apagá y volvé a prender «Depuración USB», y conectá con la pantalla desbloqueada.
- **De celular a celular, el que revisa no ve al otro.** Con un cable USB‑C a USB‑C, cualquiera de los dos puede quedar "a cargo" de la conexión. Tiene que ser el que revisa: la señal es que en él aparece el cartel **«Abrir con»** al enchufar. Si sale en el otro, desenchufá y volvé a enchufar. No toques las opciones de USB de las notificaciones, porque eso invierte la conexión. Con un adaptador OTG no hay que hacer nada de esto.
- **«Otro programa está usando el celular».** Cerrá `adb`, Android Studio o Smart Switch en la compu (`adb kill-server`).

## Qué revisa

| Chequeo | Cómo |
|---|---|
| Bootloader desbloqueado / sistema modificado | `ro.boot.flash.locked`, estado de arranque verificado |
| Root (Magisk, KernelSU, APatch) | binarios `su`, montajes, apps de root, procesos con contexto de root |
| Root abierto por cable | `su -c id` (solo informa si se entrega sin pedir permiso) |
| Herramientas de servicio técnico (Chimera) | propiedades y servicios que dejan en el arranque |
| Programas ocultos con control total | procesos de root que no son de la herramienta de root |
| Knox y Knox Guard (bloqueo de financiación o robo) | `warranty_bit`, `knox.kg.state` (incluye «Checking» en un equipo modificado), admin de Knox Guard |
| Reseteo reciente combinado con root | historial de arranque, fecha de instalación de Ajustes |
| Cuentas ajenas, dueño del equipo, perfiles de trabajo | `dumpsys account`, `device_policy`, usuarios |
| Apps con control del celular | administradores, servicios de accesibilidad, lectores de notificaciones |
| Apps instaladas fuera de la tienda, apps de acceso remoto | lista de paquetes y su instalador |
| Proxy o VPN siempre activa | ajustes globales |
| Parche de seguridad | antigüedad del parche |
| Batería | salud y ciclos (cuando el fabricante los informa) |

Solo ejecuta comandos de **lectura** (`getprop`, `dumpsys`, `pm list`, `settings get`, etc.). No instala nada ni cambia ningún ajuste del celular.

**IMEI:** la página sugiere comparar en imei.info marca, modelo y color con el equipo. Si el sistema está modificado, avisa que el IMEI de `*#06#` puede no ser el de la placa: Samsung puede confirmar número de serie y modelo, pero no siempre el IMEI.

**Lo que no puede saber:** si el celular es robado (solo lo confirma la denuncia del IMEI; en Argentina, [ENACOM](https://www.enacom.gob.ar/imei)), fallas de hardware, ni apps espía hechas para esconderse del análisis.

## Cómo funciona

La página usa [WebUSB](https://developer.mozilla.org/docs/Web/API/WebUSB_API) y la librería [Tango ADB](https://github.com/yume-chan/ya-webadb) para hablar el protocolo de depuración de Android directamente desde el navegador.

```
src/
  adb-web.js    conexión USB y autorización ADB
  commands.js   comandos de solo lectura que se ejecutan en el celular
  evaluate.js   reglas: convierte las respuestas en hallazgos (rojo / amarillo / verde)
  app.js        interfaz
  analytics.js  estadísticas anónimas (visitas, pasos y errores; nada del celular)
public/
  index.html    la página (el script se arma en public/app.js)
test/
  evaluate.test.mjs        pruebas de las reglas
  fixtures/*.json          respuestas reales de celulares, sin datos personales
```

## Desarrollo

Requiere Node 20 o más nuevo.

```bash
npm install
npm test        # pruebas de las reglas
npm start       # arma la página y la sirve en http://localhost:3000
```

WebUSB necesita `https` o `localhost`. Cada push a `main` se prueba, se arma y se publica solo en GitHub Pages.

## Cómo colaborar

Las mejoras más útiles:

- **Nuevas reglas o ajustes en `src/evaluate.js`**, por ejemplo otras marcas, otros bloqueos o apps espía conocidas. Sumá una prueba en `test/evaluate.test.mjs`.
- **Datos de celulares reales** para las pruebas (`test/fixtures/`). Antes de subirlos, borrá cualquier dato personal: números de serie, IMEI, cuentas.
- **Errores de conexión** con modelos o navegadores puntuales: abrí un issue con el «Detalle técnico» que muestra la página.

Todo cambio entra por **pull request** con la plantilla completa; nadie sube directo a `main`. Cada PR queda como un solo commit y se puede deshacer con el botón **Revert**. Los detalles están en la [guía para colaborar](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE)
