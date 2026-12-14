#!/usr/bin/env node
// Descarga la lista de gasolineras adheridas del localizador oficial de Club
// MAPFRE (con permiso de MAPFRE; ver server/localizador.js) y la guarda tal
// cual en un fichero, para importarla con scripts/importar-adheridas.mjs.
//
// Uso: node scripts/descargar-adheridas.mjs salida.json
// Credenciales: MAPFRE_USUARIO y MAPFRE_CLAVE (secretos de GitHub) o, si no
// están, las que usa la propia página del mapa.

import { writeFile } from 'node:fs/promises';
import { credencialesDeLaPagina, descargarLocalizador } from '../server/localizador.js';
import { parseLocatorPayload } from '../shared/locator.js';

const salida = process.argv[2];
if (!salida) {
  console.error('Uso: node scripts/descargar-adheridas.mjs salida.json');
  process.exit(1);
}
const { MAPFRE_USUARIO: usuario, MAPFRE_CLAVE: clave } = process.env;
const cred = usuario && clave ? { usuario, clave } : await credencialesDeLaPagina();
const data = await descargarLocalizador(cred);
await writeFile(salida, JSON.stringify(data));
const lista = parseLocatorPayload(data);
const tipos = lista.reduce((t, e) => ({ ...t, [e.tipo]: (t[e.tipo] ?? 0) + 1 }), {});
console.log(`Localizador: ${lista.length} gasolineras (${Object.entries(tipos).map(([k, n]) => `${n} ${k}`).join(', ')}).`);
