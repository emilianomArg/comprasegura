# Cómo colaborar

¡Gracias por sumarte! Esta herramienta la usan personas que no saben de tecnología para decidir una compra. Por eso cada cambio tiene que ser **claro, probado y fácil de revertir**.

## Reglas del repositorio

- **Nadie sube cambios directo a `main`**, tampoco quien mantiene el proyecto. Todo entra por **pull request (PR)**.
- Un PR se puede unir solo si:
  - pasan las pruebas y la página se arma bien (control **build**);
  - la descripción está completa (control **descripcion**: las secciones *Qué cambia*, *Por qué*, *Qué toca* y *Cómo lo probé* tienen contenido);
  - no tiene conversaciones de revisión sin resolver;
  - lo une un **colaborador** (ver abajo).
- Los PR se unen con **squash**: cada PR queda como **un solo commit en `main`**, con el título y la descripción del PR. Así el historial se lee como una lista de cambios y cada uno se puede deshacer entero.
- Cada cambio en `main` se publica solo en https://comprasegura.dev.ar.

## Quién une los PR

- **Colaboradores:** personas de confianza con permiso de escritura en el repositorio. Pueden unir PR, propios o de otros, sin esperar aprobación de nadie, siempre que pasen los controles. Antes de unir un PR ajeno, lo leen completo.
- **Cualquier otra persona:** puede abrir PR desde su fork. Un colaborador lo revisa y lo une.
- **Por qué no se une nada automáticamente:** la página ejecuta comandos en los celulares de quienes la usan. Los controles verifican pruebas y descripción, pero no detectan un cambio malicioso; por eso siempre lo une una persona de confianza.

Al revisar un PR ajeno, prestá especial atención a:

- comandos nuevos en `src/commands.js`: tienen que ser **solo de lectura**;
- cualquier envío de datos fuera del navegador (`fetch`, imágenes o scripts de otros sitios): lo único que sale son las estadísticas anónimas de `src/analytics.js`, con una lista fija de eventos y **nunca** datos del celular revisado. Un cambio ahí se revisa con especial cuidado;
- dependencias nuevas en `package.json`.

Para sumarte como colaborador, participá con algunos PR y pedilo en un issue.

## Paso a paso

1. Abrí un **issue** para contar el problema o la idea, salvo que sea un arreglo chico.
2. Hacé un fork (o una rama, si tenés acceso) con un nombre descriptivo: `regla-motorola-financiacion`, `arreglo-aviso-depuracion`.
3. Hacé el cambio **acotado a un solo tema**. Si son dos cosas distintas, son dos PR.
4. Corré las pruebas:
   ```bash
   npm install
   npm test
   npm start   # para probar la página en http://localhost:3000
   ```
5. Abrí el PR y completá la plantilla. Escribí el título como una frase: *"Detectar bloqueo de financiación en Motorola"*, no *"fix"*.

## Si algo se rompe

Cada PR unido tiene un botón **Revert** en GitHub. Crea un PR nuevo que deshace exactamente ese cambio, sin tocar los anteriores ni los posteriores. Se revisa y se une como cualquier otro, y la página vuelve a publicarse sola.

## Qué tener en cuenta según la parte que toques

| Parte | Cuidado |
|---|---|
| `src/commands.js` | Solo comandos **de lectura**. Nada que instale, borre o cambie ajustes del celular. |
| `src/evaluate.js` | Cada regla nueva necesita una prueba en `test/evaluate.test.mjs`. Explicá en el texto del hallazgo qué significa y **qué hacer**, en lenguaje simple. |
| `src/adb-web.js` | Probalo con un celular real, desde compu y si podés de celular a celular. |
| `test/fixtures/` | Datos reales de celulares **sin** IMEI, números de serie, cuentas ni teléfonos. |
| Textos | Español rioplatense, simple, para alguien que no sabe de tecnología. |

## Reportar un problema

Usá las plantillas de issue. Si la página mostró un error, pegá el **Detalle técnico** que aparece debajo del mensaje y decí qué celular, qué Android y qué navegador usaste.
