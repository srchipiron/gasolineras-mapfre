#!/usr/bin/env node
// Parte la copia de precios en teselas (ver shared/cerca.js) para que el móvil pueda leer solo su zona desde
// GitHub cuando Render está dormido. Uso: node scripts/teselas-precios.mjs <carpeta de la copia>
// Lee <carpeta>/estaciones.json y, si está y es de ayer, <carpeta>/ayer.json. Escribe <carpeta>/teselas/*.json.
// Con <carpeta>/historico.json escribe también <carpeta>/historial/*.json (la gráfica de 14 días de la ficha).

import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hacerTeselas, historialPorTesela } from '../shared/cerca.js';
import { madridDate } from '../server/store.js';

const [dir] = process.argv.slice(2);
if (!dir) {
  console.error('Uso: node scripts/teselas-precios.mjs <carpeta de la copia>');
  process.exit(1);
}
const copia = JSON.parse(await readFile(join(dir, 'estaciones.json'), 'utf8'));
let ayer = null;
try {
  ayer = JSON.parse(await readFile(join(dir, 'ayer.json'), 'utf8'));
  // Solo si de verdad es el día anterior a los precios: si no, la flecha «desde ayer» mentiría.
  if (ayer?.date !== madridDate(new Date(copia.fetchedAt), -1)) ayer = null;
} catch { /* sin precios de ayer */ }

const teselas = hacerTeselas(copia, ayer);
const out = join(dir, 'teselas');
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
for (const [clave, t] of Object.entries(teselas)) await writeFile(join(out, `${clave}.json`), JSON.stringify(t));
console.log(`Teselas: ${Object.keys(teselas).length} (${copia.stations.length} estaciones${ayer ? `, con los precios de ${ayer.date}` : ', sin precios de ayer'}).`);

// Histórico de 14 días por gasolinera, por teselas (si no está, la ficha usa solo el del servidor).
try {
  const historico = JSON.parse(await readFile(join(dir, 'historico.json'), 'utf8'));
  const porTesela = historialPorTesela(historico, copia);
  const outH = join(dir, 'historial');
  await rm(outH, { recursive: true, force: true });
  await mkdir(outH, { recursive: true });
  for (const [clave, t] of Object.entries(porTesela)) await writeFile(join(outH, `${clave}.json`), JSON.stringify(t));
  console.log(`Histórico por teselas: ${Object.keys(porTesela).length} (${historico.dias.length} días).`);
} catch (err) {
  console.log(`Sin histórico por teselas: ${err.message}`);
}
