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

const out = process.argv[2];
if (!out) {
  console.error('Uso: node scripts/copia-precios.mjs <fichero de salida>');
  process.exit(1);
}

const client = createMineturClient({ timeoutMs: 120000 });
let lastError;
for (let intento = 1; intento <= 2; intento++) {
  try {
    const copia = buildCopia(await client.fetchAll());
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
try {
  const logger = { warn: (m) => console.log(`AVISO ${m}`), info: (m) => console.log(m) };
  // Varias vueltas: lo ya descargado se guarda entre vueltas, así que cada una avanza.
  const geoportal = createGeoportalLoader({ logger });
  let copia;
  for (let vuelta = 1; vuelta <= 3 && !copia; vuelta++) {
    try {
      copia = await geoportal();
    } catch (err) {
      console.log(`Vuelta ${vuelta}/3 del Geoportal sin éxito: ${err.message}`);
      if (vuelta < 3) await new Promise((r) => setTimeout(r, 20_000));
      else throw err;
    }
  }
  const { via, ...limpia } = copia; // `via` es solo para el servidor
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(limpia));
  console.log(`Copia escrita desde el Geoportal: ${limpia.stations.length} gasolineras (${limpia.fecha})`);
  process.exit(0);
} catch (err) {
  console.error(`Tampoco responde el Geoportal: ${err.message}`);
  process.exit(2);
}
