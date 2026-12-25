// Las skills del proyecto (.claude/skills) y CLAUDE.md: que cada skill se pueda cargar (nombre y descripción),
// que no apunte a ficheros que no existen y que las reglas que solo cambia Javi sigan escritas en CLAUDE.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const RAIZ = resolve(dirname(new URL(import.meta.url).pathname), '..');
const SKILLS = join(RAIZ, '.claude/skills');
const carpetas = readdirSync(SKILLS).filter((d) => statSync(join(SKILLS, d)).isDirectory());

test('cada skill tiene SKILL.md con su nombre y una descripción de qué hace y cuándo usarla', () => {
  assert.ok(carpetas.length > 0);
  for (const d of carpetas) {
    const texto = readFileSync(join(SKILLS, d, 'SKILL.md'), 'utf8');
    const cabecera = texto.match(/^---\n([\s\S]*?)\n---/);
    assert.ok(cabecera, `${d}: falta la cabecera ---`);
    assert.match(cabecera[1], new RegExp(`^name: ${d}$`, 'm'), `${d}: el name no coincide con la carpeta`);
    const desc = cabecera[1].match(/^description: (.+)$/m)?.[1] ?? '';
    assert.ok(desc.length > 60, `${d}: descripción demasiado corta`);
  }
});

test('las skills no apuntan a ficheros que no existen', () => {
  for (const d of carpetas) {
    const base = join(SKILLS, d);
    const texto = readFileSync(join(base, 'SKILL.md'), 'utf8');
    const enlaces = [...texto.matchAll(/\]\((\.{1,2}\/[^)#\s]+|[\w-]+\.md)\)/g)].map((m) => join(base, m[1]));
    const rutas = [...texto.matchAll(/(\.claude\/skills\/[\w./-]+\.(?:mjs|sh|md))/g)].map((m) => join(RAIZ, m[1]));
    if (texto.includes('`referencia.md`')) rutas.push(join(base, 'referencia.md'));
    for (const f of [...enlaces, ...rutas]) assert.ok(existsSync(f), `${d}: no existe ${f.replace(RAIZ + '/', '')}`);
  }
});

test('CLAUDE.md nombra las skills propias y guarda las reglas que solo cambia Javi', () => {
  const claude = readFileSync(join(RAIZ, 'CLAUDE.md'), 'utf8');
  for (const s of ['publicar', 'revisar-app']) assert.ok(carpetas.includes(s) && claude.includes(`\`${s}\``), s);
  for (const regla of ['6 %', '3 %', '100 €/día', '300 €/semana', 'candado', 'un tercero', 'oferta sin confirmar', 'VERSION', 'identificadores de modelo'])
    assert.ok(claude.includes(regla), `CLAUDE.md ha perdido: ${regla}`);
});
