#!/usr/bin/env node
// Actualiza config/adheridas.json, la lista compartida de gasolineras adheridas.
//
// Uso:
//   node scripts/importar-adheridas.mjs [opciones] fichero [fichero...]
//
// Cada fichero puede ser:
//   - una respuesta del localizador oficial de Club MAPFRE (JSON)
//   - un HAR exportado desde la pestaña Red del navegador
//   - una lista exportada desde la app (Ajustes → Exportar lista)
//
// Opciones:
//   --provincias 04,11,14   provincias que la lista cubre por completo
//                           (por defecto ninguna, salvo las de una lista exportada)
//   --toda-espana           la lista cubre toda España: el localizador devuelve
//                           todas las adheridas en cada respuesta, así que
//                           cuentan como completas todas las provincias
//   --reemplazar            empieza de cero en vez de añadir a la lista actual
//   --datos ruta.json       caché de estaciones del Ministerio (data/estaciones.json)
//   --salida ruta.json      dónde guardar la lista (por defecto config/adheridas.json)
//   --comprobar-con ruta    lista anterior: si la nueva tiene muchas menos, no se guarda
//                           (sale con código 2; lo usa la descarga diaria)

import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parseLocatorPayload } from '../shared/locator.js';
import { matchEntries, provinceSummary, normalizeOfficial } from '../server/adheridas.js';
import { createMineturClient, parseResponse } from '../server/minetur.js';
import { motivoParaNoPublicar } from '../server/localizador.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CONFIG = join(ROOT, 'config', 'adheridas.json');

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const flag = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return false;
  args.splice(i, 1);
  return true;
};
const provinciasArg = opt('--provincias');
const datos = opt('--datos') ?? join(ROOT, 'data', 'estaciones.json');
const OUT = opt('--salida') ?? CONFIG;
const comprobarCon = opt('--comprobar-con');
const reemplazar = flag('--reemplazar');
const todaEspana = flag('--toda-espana');
if (!args.length) {
  console.error('Uso: node scripts/importar-adheridas.mjs [--provincias 04,11 | --toda-espana] [--reemplazar] fichero...');
  process.exit(1);
}

// Una estación por línea: el fichero ocupa poco y los cambios se leen bien en git.
function serialize(list) {
  const { stations, ...head } = list;
  const rows = Object.entries(stations).map(([id, v]) => `    ${JSON.stringify(id)}: ${JSON.stringify(v)}`);
  const body = rows.length ? `{\n${rows.join(',\n')}\n  }` : '{}';
  return `${JSON.stringify({ ...head, stations: '@@' }, null, 2).replace('"@@"', body)}\n`;
}

async function loadStations() {
  if (existsSync(datos)) {
    const d = JSON.parse(await readFile(datos, 'utf8'));
    if (Array.isArray(d.stations)) return d.stations;
  }
  console.log('Descargando estaciones del Ministerio…');
  return parseResponse(await createMineturClient().fetchAll()).stations;
}

const current = reemplazar ? normalizeOfficial({}) : normalizeOfficial(JSON.parse(await readFile(existsSync(OUT) ? OUT : CONFIG, 'utf8')));
const entries = [];
const exported = [];
for (const f of args) {
  const data = JSON.parse((await readFile(f, 'utf8')).replace(/^﻿/, ''));
  if (data && typeof data.stations === 'object' && !Array.isArray(data.stations) && Array.isArray(data.provinces)) {
    exported.push(normalizeOfficial(data));
  } else {
    // Varios HAR repiten las mismas estaciones: solo una vez cada una.
    const seen = new Set(entries.map((e) => `${e.lat.toFixed(5)},${e.lon.toFixed(5)}`));
    for (const e of parseLocatorPayload(data)) {
      const k = `${e.lat.toFixed(5)},${e.lon.toFixed(5)}`;
      if (!seen.has(k)) seen.add(k), entries.push(e);
    }
  }
}

const stations = await loadStations();
const { matched, unmatched } = matchEntries(entries, stations);
const next = normalizeOfficial(current);
for (const m of matched) next.stations[m.id] = { tipo: m.tipo, nombre: m.nombre, ...(m.ventajas ? { ventajas: m.ventajas } : {}) };
const provinces = new Set(next.provinces);
for (const e of exported) {
  Object.assign(next.stations, e.stations);
  e.provinces.forEach((p) => provinces.add(p));
}
// Una provincia solo se da por completa si se indica: con una importación
// parcial dejarían de contar gasolineras que sí están adheridas.
if (provinciasArg) provinciasArg.split(',').map((p) => p.trim().padStart(2, '0')).filter((p) => /^\d{2}$/.test(p)).forEach((p) => provinces.add(p));
if (todaEspana) stations.forEach((s) => s.idProvincia && provinces.add(s.idProvincia));
next.provinces = [...provinces].sort();
next.updatedAt = new Date().toISOString().slice(0, 10);
next.source = 'Localizador de Club MAPFRE (mapfretecuidamos.com/gasolineras)';
// La lista anterior se lee fuera del `if`: se usa también después de guardar, para contar los cambios.
const anterior = comprobarCon && existsSync(comprobarCon) ? normalizeOfficial(JSON.parse(await readFile(comprobarCon, 'utf8'))) : null;
if (comprobarCon) {
  const motivo = motivoParaNoPublicar(Object.keys(next.stations).length);
  if (motivo) {
    console.error(`No guardo la lista: ${motivo}. Se queda la anterior.`);
    process.exit(2);
  }
}
await writeFile(OUT, serialize(next));
if (comprobarCon && anterior) {
  const antes = new Set(Object.keys(anterior.stations));
  const ahora = new Set(Object.keys(next.stations));
  const nuevas = [...ahora].filter((id) => !antes.has(id));
  const quitadas = [...antes].filter((id) => !ahora.has(id));
  console.log(`Cambios frente a la lista anterior: ${nuevas.length} nuevas, ${quitadas.length} quitadas.`);
  for (const id of nuevas.slice(0, 30)) console.log(`  + ${next.stations[id].nombre ?? id}`);
  for (const id of quitadas.slice(0, 30)) console.log(`  - ${anterior.stations[id].nombre ?? id}`);
}

const totals = {};
for (const s of stations) totals[s.idProvincia] = (totals[s.idProvincia] ?? 0) + 1;
console.log(`Leídas ${entries.length} estaciones del localizador; emparejadas ${matched.length}, sin emparejar ${unmatched.length}.`);
for (const p of provinceSummary(matched)) console.log(`  ${p.idProvincia} ${p.province}: ${p.count} de ${totals[p.idProvincia]} gasolineras`);
if (unmatched.length) {
  console.log('Sin emparejar (revísalas a mano):');
  for (const u of unmatched.slice(0, 50)) console.log(`  - ${u.nombre} · ${u.direccion}, ${u.localidad} (${u.lat}, ${u.lon})`);
}
console.log(`Lista guardada en ${OUT === CONFIG ? 'config/adheridas.json' : OUT}: ${Object.keys(next.stations).length} estaciones, provincias ${next.provinces.join(', ') || '—'}.`);
