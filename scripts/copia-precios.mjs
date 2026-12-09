#!/usr/bin/env node
// Descarga los precios y escribe la copia (ver server/copia.js).
// Uso: node scripts/copia-precios.mjs salida/estaciones.json
// Primero la API del Ministerio; si no responde, el Geoportal de Gasolineras (su web oficial, mismos datos). Aquí hay
// más tiempo y paciencia que en el servidor de Render, que a veces no consigue que el Geoportal le conteste.
// Sale con 2 si no responde ninguno (el trabajo de GitHub lo cuenta como aviso, no como fallo).

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createMineturClient } from '../server/minetur.js';
import { buildCopia } from '../server/copia.js';
import { createGeoportalLoader } from '../server/geoportal.js';
import { createExcelLoader } from '../server/excel.js';
import { createCopiaLoader } from '../server/copia.js';
import { createGpsLoader } from '../server/gps.js';

const out = process.argv[2];
if (!out) {
  console.error('Uso: node scripts/copia-precios.mjs <fichero de salida>');
  process.exit(1);
}

const client = createMineturClient({ timeoutMs: 120000 });
let lastError;
for (let intento = 1; intento <= 2; intento++) {
  try {
    const copia = { ...buildCopia(await client.fetchAll()), origen: 'ministerio' };
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, JSON.stringify(copia));
    console.log(`Copia escrita: ${copia.stations.length} gasolineras (${copia.fecha})`);
    process.exit(0);
  } catch (err) {
    lastError = err;
    console.log(`Intento ${intento}/2 sin éxito: ${err.message}`);
    if (intento < 2) await new Promise((r) => setTimeout(r, 30_000));
  }
}
console.log(`El Ministerio no responde (${lastError.message}). Pruebo con el Geoportal de Gasolineras.`);
// Las caídas del Geoportal duran minutos: las vueltas se reparten en unos 10-12 minutos, con esperas cada vez mayores
// (lo ya descargado se guarda entre vueltas, así que cada una avanza). Se queda en 6 vueltas: nunca insiste sin fin.
// Si la búsqueda no sale, se prueba su Excel (todo en un fichero); su IDEESS se recupera con la última copia buena.
const ESPERAS_S = (process.env.COPIA_ESPERAS ?? '30,60,120,180,240').split(',').map(Number);
const logger = { warn: (m) => console.log(`AVISO ${m}`), info: (m) => console.log(m) };

async function porBusqueda() {
  const geoportal = createGeoportalLoader({ logger, keepMs: 20 * 60 * 1000 });
  for (let vuelta = 1; ; vuelta++) {
    try {
      return { ...(await geoportal()), origen: 'geoportal' };
    } catch (err) {
      console.log(`Vuelta ${vuelta}/${ESPERAS_S.length + 1} del Geoportal sin éxito: ${err.message}`);
      if (vuelta > ESPERAS_S.length) throw err;
      await new Promise((r) => setTimeout(r, ESPERAS_S[vuelta - 1] * 1000));
    }
  }
}

async function porExcel() {
  console.log('Pruebo con el Excel del Geoportal.');
  const anterior = createCopiaLoader({ minStations: 1 });
  const excel = createExcelLoader({ logger, referencia: async () => (await anterior().catch(() => null))?.stations ?? [] });
  return { ...(await excel()), origen: 'excel' };
}

// Último recurso: los ficheros diarios del Ministerio (otro servidor), aplicados a la última copia buena.
async function porGps() {
  console.log('Pruebo con los ficheros GPS del Ministerio (diarios).');
  const anterior = createCopiaLoader({ minStations: 1 });
  const gps = createGpsLoader({ logger, referencia: async () => (await anterior().catch(() => null))?.stations ?? [] });
  return { ...(await gps()), origen: 'gps' };
}

let copia;
const errores = [];
for (const fuente of [porBusqueda, porExcel, porGps]) {
  try {
    copia = await fuente();
    break;
  } catch (err) {
    errores.push(err.message);
  }
}
if (!copia) {
  console.error(`No responde ninguna fuente: ${errores.join(' · ')}`);
  process.exit(2);
}
// Nunca se pisa una copia más nueva con una más vieja (por ejemplo, los ficheros diarios de ayer sobre la del Geoportal de hoy).
const actual = await createCopiaLoader({ minStations: 1 })().catch(() => null);
if (actual && Date.parse(actual.fetchedAt) >= Date.parse(copia.fetchedAt)) {
  console.error(`La copia de GitHub (${actual.fecha}, ${actual.origen ?? 'sin origen'}) ya es igual de nueva o más que la que se ha conseguido (${copia.fecha}, ${copia.origen}): no se sobrescribe.`);
  process.exit(2);
}
const { via, ...limpia } = copia; // `via` es solo para el servidor
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(limpia));
console.log(`Copia escrita (${limpia.origen}): ${limpia.stations.length} gasolineras (${limpia.fecha})`);
process.exit(0);
