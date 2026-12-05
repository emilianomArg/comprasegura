<!--
Título del PR: una frase que diga qué cambia, en presente.
  Bien: "Detectar bloqueo de financiación en Motorola"
  Mal:  "fix", "cambios", "update evaluate.js"
El título y esta descripción quedan como el commit en main: escribilos para quien lo lea dentro de un año.
-->

## Qué cambia

<!-- Qué hace distinto la herramienta después de este PR. Si cambia lo que ve la persona, describilo o agregá una captura. -->

## Por qué

<!-- El problema que resuelve. Si hay un issue, enlazalo: "Cierra #12". -->

## Qué toca

<!-- Marcá las partes afectadas y aclará lo importante de cada una. -->

- [ ] Reglas y veredicto (`src/evaluate.js`)
- [ ] Comandos que se ejecutan en el celular (`src/commands.js`)
- [ ] Conexión USB / ADB (`src/adb-web.js`)
- [ ] Interfaz y textos (`src/app.js`, `public/index.html`)
- [ ] Pruebas o datos de prueba (`test/`)
- [ ] Publicación, dependencias o configuración (`.github/`, `package.json`)
- [ ] Documentación

## Cómo lo probé

<!-- Pruebas automáticas que sumaste y pruebas manuales: con qué celular, Android, navegador y si fue desde compu o celular a celular. -->

## Riesgos y cómo volver atrás

<!-- Qué podría romperse y a quién afectaría. Si algo sale mal, alcanza con el botón "Revert" de este PR, salvo que aclares otra cosa acá. -->

## Lista de control

- [ ] `npm test` pasa y sumé pruebas para lo nuevo.
- [ ] Los comandos nuevos en el celular son **solo de lectura** (no instalan ni cambian nada).
- [ ] No subí datos personales (IMEI, números de serie, cuentas, teléfonos) en pruebas ni capturas.
- [ ] Actualicé el README si cambia cómo se usa o qué se revisa.
