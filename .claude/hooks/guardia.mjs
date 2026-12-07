#!/usr/bin/env node
// Guardia de Tréboles: frena antes de que pase lo que Javi tiene prohibido (CLAUDE.md y docs/taller/GUIA.md).
// Claude Code la llama antes de cada orden de terminal (`.claude/settings.json`). Salir con 2 frena la orden y le
// cuenta al agente el porqué. Solo mira lo que se va a ejecutar: el texto entre comillas y el de un «<<EOF … EOF» no
// cuenta (escribir un informe o un commit que nombre algo prohibido no se frena), salvo el mensaje de un commit, que
// no puede llevar identificadores de modelo. Sus pruebas: test/guardia.test.js (corren con `npm test`).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const REGLAS = [
  [/^git\s+push\b.*\s(--force|-f|--force-with-lease)(\s|=|$)/, 'nada de forzar al subir: trae lo último de origin y sube normal'],
  [/^git\s+push\b.*(\s|:)(main|desarrollo)(\s|$)/, 'a main (la web de verdad) y a desarrollo (pruebas) solo se llega por petición (pull request)'],
  [/^git\s+(config|commit)\b.*--global\b/, 'no se toca la configuración global de git'],
  [/^gh\s+api\b.*\/(branches\/[^ ]+\/protection|actions\/secrets|hooks)\b/, 'ajustes del repositorio, secretos y webhooks: solo Javi'],
  [/^gh\s+api\b.*-X\s*DELETE\b.*\/git\/refs\/heads\/(main|desarrollo)\b/, 'main y desarrollo no se borran nunca'],
];
const MODELO = /claude-(opus|sonnet|haiku|fable)-\d/i;

/** Quita los textos (lo de dentro de un «<<EOF … EOF» y de las comillas) y deja las órdenes, una por elemento. */
export function ordenes(linea) {
  let s = String(linea ?? '');
  s = s.replace(/<<-?\s*(['"]?)(\w+)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\n|$)/g, (m) => m.slice(0, m.indexOf('\n')));
  s = s.replace(/'[^']*'/g, "''").replace(/"(?:[^"\\]|\\.)*"/g, '""');
  return s
    .split(/\n|;|&&|\|\||\||\$\(|`|\(|\)/)
    .map((o) => o.trim().replace(/^((sudo|env|time|exec|\w+=\S*)\s+)+/g, '').replace(/^git\s+((-C|-c)\s+\S+\s+)+/, 'git ').trim())
    .filter(Boolean);
}

/** Devuelve por qué se frena la llamada, o null si puede seguir. */
export function revisar(llamada) {
  const { tool_name: herramienta = '', tool_input: datos = {} } = llamada ?? {};
  if (herramienta !== 'Bash') return null;
  const orden = datos.command ?? '';
  const lista = ordenes(orden);
  for (const o of lista) {
    const regla = REGLAS.find(([patron]) => patron.test(o));
    if (regla) return regla[1];
  }
  if (lista.some((o) => /^git\s+commit\b/.test(o)) && MODELO.test(orden)) return 'sin identificadores de modelo en los commits';
  return null;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let porque = null;
  try {
    porque = revisar(JSON.parse(readFileSync(0, 'utf8')));
  } catch {
    process.exit(0); // si no se entiende la llamada, no se frena nada
  }
  if (porque) {
    process.stderr.write(`Guardia de Tréboles: ${porque}. Si te frena, no la rodees: busca el camino de docs/taller/GUIA.md.\n`);
    process.exit(2);
  }
}
