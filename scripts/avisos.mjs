#!/usr/bin/env node
// Avisos del taller: lo que caduca o cambia sin que nadie toque el código.
// Lo lanza cada día GitHub Actions (.github/workflows/avisos.yml, gratis, sin gastar créditos de Claude) y abre o
// pone al día la incidencia «Avisos del taller». Los agentes la leen al empezar su turno.
//
//   node scripts/avisos.mjs            # mira todo, también la web de Club MAPFRE
//   node scripts/avisos.mjs --sin-red  # solo fechas (sin descargar nada)
//
// Escribe los avisos en Markdown por la salida y, si existe GITHUB_OUTPUT, «hay=1|0».
// Nunca cambia nada: solo avisa. Los porcentajes de tréboles solo los cambia Javi (CLAUDE.md).
import { readFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PROGRAM } from '../shared/treboles.js';

const URL_ADHERIDAS_DIARIA = 'https://raw.githubusercontent.com/srchipiron/gasolineras-mapfre/adheridas/adheridas.json';

export const URL_CONDICIONES = 'https://www.mapfretecuidamos.com/particulares/ahorro-y-treboles/ahorro-al-repostar/';
export const DIAS_AVISO_CADUCIDAD = 30;
export const DIAS_LISTA_VIEJA = 50; // la app avisa a los 60; el taller, antes

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

const dias = (desdeISO, hastaISO) => Math.round((Date.parse(`${hastaISO}T12:00:00Z`) - Date.parse(`${desdeISO}T12:00:00Z`)) / 86400000);
const num = (s) => Number(String(s).replace(',', '.'));

/** Texto legible de una página HTML (sin scripts, estilos ni etiquetas). */
export function textoDeHtml(html) {
  return String(html ?? '')
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&euro;/g, '€')
    .replace(/&amp;/g, '&')
    .replace(/&#8211;|&ndash;/g, '–')
    .replace(/[​\s]+/g, ' ')
    .trim();
}

/** Lo que dice la página de las condiciones (null en lo que no encuentra). */
export function leerCondiciones(texto) {
  const t = String(texto ?? '');
  const dias = t.match(/del\s+(\d{1,2})\s+al\s+(\d{1,2})\s+de\s+cada\s+mes[^%]{0,80}?(\d+(?:,\d+)?)\s*%/i);
  const resto = t.match(/resto\s+del\s+mes[^%]{0,60}?(\d+(?:,\d+)?)\s*%/i);
  const dia = t.match(/(\d+)\s*€\s*al\s+d[ií]a/i);
  const semana = t.match(/(\d+)\s*€\s*en\s+la\s+misma\s+semana/i);
  const hasta = t.match(/v[aá]lida\s+hasta\s+el\s+(\d{1,2})\s+de\s+([a-zé]+)\s+de\s+(\d{4})/i);
  let validUntil = null;
  if (hasta) {
    const m = MESES.indexOf(hasta[2].toLowerCase()) + 1;
    if (m > 0) validUntil = `${hasta[3]}-${String(m).padStart(2, '0')}-${hasta[1].padStart(2, '0')}`;
  }
  return {
    boostFromDay: dias ? Number(dias[1]) : null,
    boostToDay: dias ? Number(dias[2]) : null,
    boostPercent: dias ? num(dias[3]) : null,
    percent: resto ? num(resto[1]) : null,
    perDay: dia ? Number(dia[1]) : null,
    perWeek: semana ? Number(semana[1]) : null,
    validUntil,
  };
}

/** Diferencias entre la página y lo que usa la app. Cada una, una frase para Javi. */
export function compararCondiciones(leido, program = DEFAULT_PROGRAM) {
  const o = program.official;
  const campos = [
    ['boostPercent', o.boostPercent, 'el porcentaje de los días buenos', '%'],
    ['boostFromDay', o.boostFromDay, 'el primer día del periodo bueno', ''],
    ['boostToDay', o.boostToDay, 'el último día del periodo bueno', ''],
    ['percent', o.percent, 'el porcentaje del resto del mes', '%'],
    ['perDay', program.cap?.perDay, 'el tope por día', ' €'],
    ['perWeek', program.cap?.perWeek, 'el tope por semana', ' €'],
    ['validUntil', program.validUntil, 'la fecha hasta la que vale la oferta', ''],
  ];
  const avisos = [];
  for (const [k, app, nombre, u] of campos) {
    if (leido[k] == null) avisos.push(`No encuentro en la web de Club MAPFRE ${nombre} (la app usa ${app}${u}). Puede que hayan cambiado el texto: hay que mirarla.`);
    else if (leido[k] !== app) avisos.push(`**La web de Club MAPFRE ha cambiado ${nombre}: ahora dice ${leido[k]}${u} y la app usa ${app}${u}.** Lo tiene que confirmar Javi antes de cambiar nada.`);
  }
  return avisos;
}

/** Avisos de fechas: condiciones que caducan y lista de adheridas vieja. */
export const DIAS_DESCARGA_PARADA = 3;

export function revisarFechas({ program = DEFAULT_PROGRAM, adheridas, diaria = null, hoy }) {
  const avisos = [];
  // La descarga diaria del localizador (rama `adheridas`): si es más nueva, manda ella.
  if (diaria?.updatedAt) {
    const edad = dias(diaria.updatedAt, hoy);
    if (edad >= DIAS_DESCARGA_PARADA) avisos.push(`La descarga diaria de la lista de adheridas lleva ${edad} días sin funcionar (última: ${diaria.updatedAt}). Mira la acción «Adheridas» en GitHub.`);
    if (!adheridas?.updatedAt || diaria.updatedAt > adheridas.updatedAt) adheridas = diaria;
  }
  if (program.validUntil) {
    const quedan = dias(hoy, program.validUntil);
    if (quedan < 0) avisos.push(`**Las condiciones de tréboles de la app caducaron el ${program.validUntil}.** Hay que ponerlas al día con las nuevas de Club MAPFRE (las confirma Javi).`);
    else if (quedan <= DIAS_AVISO_CADUCIDAD) avisos.push(`Las condiciones de tréboles de la app caducan el ${program.validUntil}. Hay que mirar si Club MAPFRE ha publicado las nuevas.`);
  }
  if (adheridas?.updatedAt) {
    const edad = dias(adheridas.updatedAt, hoy);
    if (edad >= DIAS_LISTA_VIEJA) avisos.push(`La lista de gasolineras adheridas es del ${adheridas.updatedAt} (más de ${DIAS_LISTA_VIEJA} días). Conviene actualizarla con «Enviar a Tréboles» desde el ordenador.`);
  } else {
    avisos.push('No encuentro la fecha de la lista de adheridas (config/adheridas.json → updatedAt).');
  }
  return avisos;
}

async function main() {
  const sinRed = process.argv.includes('--sin-red');
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
  const adheridas = JSON.parse(readFileSync(new URL('../config/adheridas.json', import.meta.url), 'utf8'));
  let diaria = null;
  if (!sinRed) {
    try {
      const r = await fetch(URL_ADHERIDAS_DIARIA, { signal: AbortSignal.timeout(30000) });
      if (r.ok) diaria = await r.json();
    } catch { /* sin la diaria, cuenta la del repositorio */ }
  }
  const avisos = revisarFechas({ adheridas, diaria, hoy });
  if (!sinRed) {
    try {
      const r = await fetch(URL_CONDICIONES, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': 'Mozilla/5.0 (taller de Repostar con Treboles)' } });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      avisos.push(...compararCondiciones(leerCondiciones(textoDeHtml(await r.text()))));
    } catch (e) {
      avisos.push(`No he podido leer la web de condiciones de Club MAPFRE (${e.message}). Si se repite varios días, hay que mirarla a mano: ${URL_CONDICIONES}`);
    }
  }
  const salida = avisos.length
    ? `Avisos del ${hoy} (los genera cada día \`scripts/avisos.mjs\`; se cierra sola cuando no queda ninguno):\n\n${avisos.map((a) => `- ${a}`).join('\n')}\n`
    : `Sin avisos el ${hoy}.\n`;
  process.stdout.write(salida);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `hay=${avisos.length ? 1 : 0}\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
