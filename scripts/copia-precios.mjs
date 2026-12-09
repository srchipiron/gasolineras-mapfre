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
const ESPERAS_S = (process.env.COPIA_ESPERAS ?? '30,60,120,180,240').split(',').map(Number);
try {
  const logger = { warn: (m) => console.log(`AVISO ${m}`), info: (m) => console.log(m) };
  const geoportal = createGeoportalLoader({ logger, keepMs: 20 * 60 * 1000 });
  let copia;
  for (let vuelta = 1; !copia; vuelta++) {
    try {
      copia = await geoportal();
    } catch (err) {
      console.log(`Vuelta ${vuelta}/${ESPERAS_S.length + 1} del Geoportal sin éxito: ${err.message}`);
      if (vuelta > ESPERAS_S.length) throw err;
      await new Promise((r) => setTimeout(r, ESPERAS_S[vuelta - 1] * 1000));
    }
  }
  const { via, ...limpia } = copia; // `via` es solo para el servidor
  limpia.origen = 'geoportal';
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(limpia));
  console.log(`Copia escrita desde el Geoportal: ${limpia.stations.length} gasolineras (${limpia.fecha})`);
  process.exit(0);
} catch (err) {
  console.error(`Tampoco responde el Geoportal: ${err.message}`);
  process.exit(2);
}
