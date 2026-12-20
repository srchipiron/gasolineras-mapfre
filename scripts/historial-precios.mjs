#!/usr/bin/env node
// Actualiza el histórico propio (hoy.json, ayer.json, tendencia.json e historico.json, 14 días por gasolinera; ver
// server/historial.js) con la copia recién
// descargada. Uso: node scripts/historial-precios.mjs <carpeta de la copia> <carpeta de trabajo>
// Lee el histórico anterior de la carpeta de trabajo (vueltas anteriores de la misma ejecución) o, si no está, de la
// rama `datos`. Escribe el nuevo en las dos carpetas. Si no puede leer el anterior (fallo de red, no «no existe»),
// sale con 3 y el trabajo no publica esta vuelta: publicar sin él borraría el histórico de la rama.

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { actualizarHistorial, actualizarHistorico } from '../server/historial.js';

const [dirCopia, dirTrabajo] = process.argv.slice(2);
if (!dirCopia || !dirTrabajo) {
  console.error('Uso: node scripts/historial-precios.mjs <carpeta de la copia> <carpeta de trabajo>');
  process.exit(1);
}
const FICHEROS = ['hoy', 'ayer', 'tendencia', 'historico'];
const repo = process.env.GITHUB_REPOSITORY ?? 'srchipiron/gasolineras-mapfre';
const token = process.env.GH_TOKEN;

async function deRama(nombre) {
  // Con token, la API de GitHub (sin la caché de unos minutos de raw.githubusercontent.com).
  const url = token
    ? `https://api.github.com/repos/${repo}/contents/${nombre}.json?ref=datos`
    : `https://raw.githubusercontent.com/${repo}/datos/${nombre}.json`;
  const headers = token ? { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github.raw' } : {};
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const r = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
      if (r.status === 404) return null; // aún no existe: se empieza de cero
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      return await r.json();
    } catch (err) {
      if (intento === 3) throw new Error(`No se pudo leer ${nombre}.json de la rama datos: ${err.message}`);
      await new Promise((res) => setTimeout(res, 5000 * intento));
    }
  }
}

async function previo() {
  const out = {};
  for (const f of FICHEROS) {
    try {
      out[f] = JSON.parse(await readFile(join(dirTrabajo, `${f}.json`), 'utf8'));
    } catch {
      out[f] = await deRama(f);
    }
  }
  return out;
}

try {
  const copia = JSON.parse(await readFile(join(dirCopia, 'estaciones.json'), 'utf8'));
  const antes = await previo();
  const nuevo = actualizarHistorial(antes, copia);
  // Histórico de cada gasolinera (14 días): si aún no existe, empieza con ayer.
  const base = antes.historico ?? actualizarHistorico(null, nuevo.ayer);
  nuevo.historico = actualizarHistorico(base, nuevo.hoy);
  await mkdir(dirTrabajo, { recursive: true });
  for (const f of FICHEROS) {
    if (nuevo[f] == null) continue;
    const texto = JSON.stringify(nuevo[f]);
    await writeFile(join(dirCopia, `${f}.json`), texto);
    await writeFile(join(dirTrabajo, `${f}.json`), texto);
  }
  console.log(`Histórico: hoy ${nuevo.hoy.date}, ayer ${nuevo.ayer?.date ?? '—'}, tendencia de ${Object.keys(nuevo.tendencia.days).length} días, ${nuevo.historico?.dias.length ?? 0} días por gasolinera`);
} catch (err) {
  console.error(err.message);
  process.exit(3);
}
