// Controla que el PR tenga un título claro y la plantilla completa.
// Se ejecuta en GitHub Actions con el evento del PR.
import { readFileSync } from "node:fs";

const { pull_request: pr } = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
const title = (pr.title || "").trim();
const body = (pr.body || "").replace(/<!--[\s\S]*?-->/g, "");
const errors = [];

if (title.length < 12 || /^(fix|update|cambios?|wip|test|arreglo)\b\.?$/i.test(title)) {
  errors.push(`El título "${title}" no dice qué cambia. Escribilo como una frase, por ejemplo "Detectar bloqueo de financiación en Motorola".`);
}

function section(name) {
  const m = body.match(new RegExp(`^##\\s+${name}\\s*$([\\s\\S]*?)(?=^##\\s|$(?![\\s\\S]))`, "mi"));
  return m ? m[1].trim() : null;
}

for (const name of ["Qué cambia", "Por qué", "Cómo lo probé"]) {
  const text = section(name);
  if (text === null) errors.push(`Falta la sección "## ${name}" de la plantilla.`);
  else if (text.replace(/\s+/g, " ").length < 15) errors.push(`La sección "${name}" está vacía o es demasiado corta.`);
}

const toca = section("Qué toca");
if (toca === null) errors.push('Falta la sección "## Qué toca" de la plantilla.');
else if (!/^\s*-\s*\[[xX]\]/m.test(toca)) errors.push('En "Qué toca" marcá al menos una parte afectada con [x].');

if (errors.length) {
  console.log("La descripción del PR necesita completarse:\n");
  for (const e of errors) console.log(`- ${e}`);
  console.log("\nEditá el PR en GitHub y este control se vuelve a correr solo.");
  process.exit(1);
}
console.log("Título y descripción completos.");
