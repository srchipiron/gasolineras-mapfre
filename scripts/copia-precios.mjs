#!/usr/bin/env node
// Descarga los precios del Ministerio y escribe la copia (ver server/copia.js).
// Uso: node scripts/copia-precios.mjs salida/estaciones.json
// La copia solo guarda lo que viene del Ministerio (nunca de GasolAPP). Sale con 2 si no responde (el trabajo de
// GitHub lo cuenta como aviso, no como fallo).

import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createMineturClient } from '../server/minetur.js';
import { buildCopia } from '../server/copia.js';

const out = process.argv[2];
if (!out) {
  console.error('Uso: node scripts/copia-precios.mjs <fichero de salida>');
  process.exit(1);
}

const client = createMineturClient({ timeoutMs: 120000 });
let lastError;
for (let intento = 1; intento <= 4; intento++) {
  try {
    const copia = buildCopia(await client.fetchAll());
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, JSON.stringify(copia));
    console.log(`Copia escrita: ${copia.stations.length} gasolineras (${copia.fecha})`);
    process.exit(0);
  } catch (err) {
    lastError = err;
    console.log(`Intento ${intento}/4 sin éxito: ${err.message}`);
    if (intento < 4) await new Promise((r) => setTimeout(r, 30_000));
  }
}
console.error(`El Ministerio no responde: ${lastError.message}`);
process.exit(2);
