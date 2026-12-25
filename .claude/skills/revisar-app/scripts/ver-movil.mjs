#!/usr/bin/env node
// Mira la app como en el móvil de Javi: 390×844, tema claro y oscuro, las cinco pestañas tras buscar una ciudad.
// Guarda capturas y falla (salida 1) si hay errores en la consola, respuestas 4xx/5xx o identificadores repetidos.
//
//   node .claude/skills/revisar-app/scripts/ver-movil.mjs [url] [carpeta] [ciudad]
//   por defecto: http://localhost:3000, $TMPDIR/ver-movil, Madrid
//
// Usa el Playwright ya instalado en la nube (no instales nada). Las capturas van a una carpeta temporal:
// no se suben al repositorio (es público y pesan).
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [url = 'http://localhost:3000', carpeta = join(tmpdir(), 'ver-movil'), ciudad = 'Madrid'] = process.argv.slice(2);
mkdirSync(carpeta, { recursive: true });
const PESTANAS = ['results', 'route', 'favorites', 'log', 'settings'];
const problemas = [];

const navegador = await chromium.launch();
try {
  for (const tema of ['light', 'dark']) {
    const ctx = await navegador.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: tema, locale: 'es-ES' });
    await ctx.addInitScript(() => { try { localStorage.setItem('gm.bienvenida.v2', 'visto'); } catch {} });
    const page = await ctx.newPage();
    page.on('console', (m) => { if (m.type() === 'error') problemas.push(`[${tema}] consola: ${m.text()}`); });
    page.on('pageerror', (e) => problemas.push(`[${tema}] error: ${e.message}`));
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(url)) problemas.push(`[${tema}] ${r.status()} ${r.url()}`); });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.fill('#q', ciudad);
    await page.click('#search-form button[type=submit]');
    await page.waitForSelector('#results .result', { timeout: 60000 }).catch(() => problemas.push(`[${tema}] la lista no salió en 60 s`));
    await page.waitForTimeout(800);
    for (const p of PESTANAS) {
      await page.click(`nav [data-tab="${p}"], [role=tab][data-tab="${p}"]`);
      await page.waitForTimeout(500);
      const fichero = join(carpeta, `${tema}-${p}.png`);
      await page.screenshot({ path: fichero });
      console.log(fichero);
    }
    const repetidos = await page.evaluate(() => {
      const vistos = new Map();
      for (const el of document.querySelectorAll('[id]')) vistos.set(el.id, (vistos.get(el.id) ?? 0) + 1);
      return [...vistos].filter(([, n]) => n > 1).map(([id]) => id);
    });
    if (repetidos.length) problemas.push(`[${tema}] id repetidos: ${repetidos.join(', ')}`);
    await ctx.close();
  }
} finally {
  await navegador.close();
}
if (problemas.length) {
  console.error(`\n${problemas.length} problema(s):\n- ${problemas.join('\n- ')}`);
  process.exit(1);
}
console.log('\nSin errores en la consola, sin 4xx/5xx y sin id repetidos.');
