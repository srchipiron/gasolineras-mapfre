// Lector mínimo de ficheros Excel antiguos (.xls, BIFF8 dentro de un contenedor OLE2/CFB), sin dependencias.
// Solo lo justo para leer el Excel de precios del Geoportal de Gasolineras: la primera hoja, con texto y números.
//   - Contenedor CFB: cabecera, FAT (con DIFAT), directorio y flujo «Workbook» (también si va en el mini-flujo).
//   - BIFF8: SST (con CONTINUE), LABELSST, LABEL, NUMBER, RK y MULRK. Fórmulas, formatos y estilos se ignoran.
// readXls(buffer) -> filas: array de arrays (celdas sin dato = undefined). Texto como string, números como number.

const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const FIN = 0xfffffffe; // fin de cadena
const LIBRE = 0xffffffff;
const MAX_FILAS = 200_000; // más que cualquier lista de gasolineras: corta ficheros absurdos
const MAX_COLUMNAS = 512;

export class XlsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'XlsError';
  }
}

// ---------------------------------------------------------------------------------------------- contenedor CFB

function leerCfb(buf) {
  if (buf.length < 512 || SIGNATURE.some((b, i) => buf[i] !== b)) throw new XlsError('No es un fichero Excel antiguo (.xls)');
  const sectorSize = 1 << buf.readUInt16LE(30);
  const miniSize = 1 << buf.readUInt16LE(32);
  if (![512, 4096].includes(sectorSize) || miniSize !== 64) throw new XlsError('Contenedor Excel con un tamaño de sector raro');
  const nFat = buf.readUInt32LE(44);
  const dirStart = buf.readUInt32LE(48);
  const miniCutoff = buf.readUInt32LE(56);
  const miniFatStart = buf.readUInt32LE(60);
  const difatStart = buf.readUInt32LE(68);
  const nDifat = buf.readUInt32LE(72);
  const offset = (sector) => (sector + 1) * sectorSize;
  const sector = (n) => {
    const o = offset(n);
    if (!Number.isInteger(n) || n < 0 || o + sectorSize > buf.length) throw new XlsError('Fichero Excel cortado o dañado');
    return buf.subarray(o, o + sectorSize);
  };

  // Sectores de la FAT: 109 en la cabecera y el resto encadenados en sectores DIFAT.
  const fatSectors = [];
  for (let i = 0; i < 109 && fatSectors.length < nFat; i++) {
    const s = buf.readUInt32LE(76 + i * 4);
    if (s !== LIBRE) fatSectors.push(s);
  }
  let d = difatStart;
  for (let i = 0; i < nDifat && d !== FIN && d !== LIBRE; i++) {
    const data = sector(d);
    const n = sectorSize / 4 - 1;
    for (let j = 0; j < n && fatSectors.length < nFat; j++) {
      const s = data.readUInt32LE(j * 4);
      if (s !== LIBRE) fatSectors.push(s);
    }
    d = data.readUInt32LE(n * 4);
  }
  const fat = [];
  for (const s of fatSectors) {
    const data = sector(s);
    for (let i = 0; i < sectorSize; i += 4) fat.push(data.readUInt32LE(i));
  }

  const cadena = (start) => {
    const out = [];
    const vistos = new Set();
    for (let s = start; s !== FIN && s !== LIBRE; s = fat[s]) {
      if (s === undefined || vistos.has(s)) throw new XlsError('Cadena de sectores dañada en el Excel');
      vistos.add(s);
      out.push(sector(s));
    }
    return Buffer.concat(out);
  };

  // Directorio: entradas de 128 bytes.
  const dir = cadena(dirStart);
  const entradas = [];
  for (let o = 0; o + 128 <= dir.length; o += 128) {
    const len = dir.readUInt16LE(o + 64);
    entradas.push({
      nombre: len >= 2 ? dir.toString('utf16le', o, o + len - 2) : '',
      tipo: dir[o + 66],
      inicio: dir.readUInt32LE(o + 116),
      tam: dir.readUInt32LE(o + 120),
    });
  }
  const raiz = entradas.find((e) => e.tipo === 5);
  const libro = entradas.find((e) => e.tipo === 2 && (e.nombre === 'Workbook' || e.nombre === 'Book'));
  if (!raiz || !libro) throw new XlsError('El Excel no tiene hoja de cálculo («Workbook»)');

  if (libro.tam >= miniCutoff) return cadena(libro.inicio).subarray(0, libro.tam);

  // Flujo pequeño: vive dentro del mini-flujo de la raíz, troceado en sectores de 64 bytes (miniFAT).
  const miniFat = [];
  const mf = cadena(miniFatStart);
  for (let i = 0; i + 4 <= mf.length; i += 4) miniFat.push(mf.readUInt32LE(i));
  const miniStream = cadena(raiz.inicio);
  const partes = [];
  const vistos = new Set();
  for (let s = libro.inicio; s !== FIN && s !== LIBRE; s = miniFat[s]) {
    if (s === undefined || vistos.has(s) || (s + 1) * miniSize > miniStream.length) throw new XlsError('Mini-flujo dañado en el Excel');
    vistos.add(s);
    partes.push(miniStream.subarray(s * miniSize, (s + 1) * miniSize));
  }
  return Buffer.concat(partes).subarray(0, libro.tam);
}

// ---------------------------------------------------------------------------------------------------- BIFF8

const BOF = 0x0809;
const EOF = 0x000a;
const SST = 0x00fc;
const CONTINUE = 0x003c;
const LABELSST = 0x00fd;
const LABEL = 0x0204;
const NUMBER = 0x0203;
const RK = 0x027e;
const MULRK = 0x00bd;

function rkANumero(rk) {
  let n;
  if (rk & 2) n = rk >> 2; // entero de 30 bits con signo
  else {
    const b = Buffer.alloc(8);
    b.writeUInt32LE((rk & 0xfffffffc) >>> 0, 4); // los 30 bits altos de un double
    n = b.readDoubleLE(0);
  }
  return rk & 1 ? n / 100 : n;
}

/** Cadenas del SST. `trozos`: datos del registro SST y de sus CONTINUE; las cadenas pueden partirse entre trozos. */
function leerSst(trozos) {
  let t = 0;
  let pos = 0;
  const cur = () => trozos[t];
  const asegura = () => {
    while (t < trozos.length && pos >= trozos[t].length) { t++; pos = 0; }
    if (t >= trozos.length) throw new XlsError('Tabla de textos del Excel cortada');
  };
  const u8 = () => { asegura(); return cur()[pos++]; };
  const u16 = () => u8() | (u8() << 8);
  const u32 = () => (u16() | (u16() << 16)) >>> 0;
  const total = (() => { u32(); return u32(); })(); // (no usado) , únicas
  const out = [];
  for (let i = 0; i < total; i++) {
    const cch = u16();
    const flags = u8();
    let alto = flags & 1;
    const runs = flags & 8 ? u16() : 0;
    const ext = flags & 4 ? u32() : 0;
    let s = '';
    let restantes = cch;
    while (restantes > 0) {
      if (pos >= cur().length) { // la cadena sigue en el trozo siguiente, que empieza con su propio byte de «alto»
        t++; pos = 0;
        if (t >= trozos.length) throw new XlsError('Tabla de textos del Excel cortada');
        alto = trozos[t][pos++] & 1;
      }
      const ancho = alto ? 2 : 1;
      const caben = Math.min(restantes, Math.floor((cur().length - pos) / ancho));
      if (caben === 0) { pos = cur().length; continue; }
      s += alto ? cur().toString('utf16le', pos, pos + caben * 2) : cur().toString('latin1', pos, pos + caben);
      pos += caben * ancho;
      restantes -= caben;
    }
    for (let k = 0; k < runs * 4 + ext; k++) u8(); // formato y datos extra: se saltan
    out.push(s);
  }
  return out;
}

/** Lee la primera hoja de un .xls: devuelve las filas como arrays (undefined donde no hay dato). */
export function readXls(buffer) {
  const wb = leerCfb(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer));
  let sst = [];
  const filas = [];
  let o = 0;
  let nivel = 0; // 0 = antes de la primera hoja, 1 = en la primera hoja, 2 = terminada
  let bofs = 0;
  let sstTrozos = null;
  const poner = (r, c, v) => {
    if (r >= MAX_FILAS || c >= MAX_COLUMNAS) throw new XlsError('El Excel es más grande de lo esperado');
    (filas[r] ??= [])[c] = v;
  };
  while (o + 4 <= wb.length) {
    const id = wb.readUInt16LE(o);
    const len = wb.readUInt16LE(o + 2);
    const d = wb.subarray(o + 4, o + 4 + len);
    o += 4 + len;
    if (sstTrozos && id === CONTINUE) { sstTrozos.push(d); continue; }
    if (sstTrozos) { sst = leerSst(sstTrozos); sstTrozos = null; }
    if (id === BOF) {
      bofs++;
      if (bofs === 2) nivel = 1; // el primer BOF es el del libro, el segundo es el de la primera hoja
      continue;
    }
    if (id === EOF) { if (nivel === 1) { nivel = 2; break; } continue; }
    if (id === SST && nivel === 0) { sstTrozos = [d]; continue; }
    if (nivel !== 1) continue;
    if (id === LABELSST && len >= 10) poner(d.readUInt16LE(0), d.readUInt16LE(2), sst[d.readUInt32LE(6)]);
    else if (id === NUMBER && len >= 14) poner(d.readUInt16LE(0), d.readUInt16LE(2), d.readDoubleLE(6));
    else if (id === RK && len >= 10) poner(d.readUInt16LE(0), d.readUInt16LE(2), rkANumero(d.readUInt32LE(6)));
    else if (id === MULRK && len >= 6) {
      const r = d.readUInt16LE(0);
      const c0 = d.readUInt16LE(2);
      const n = (len - 6) / 6;
      for (let k = 0; k < n; k++) poner(r, c0 + k, rkANumero(d.readUInt32LE(4 + k * 6 + 2)));
    } else if (id === LABEL && len >= 8) {
      const cch = d.readUInt16LE(6);
      const alto = d[8] & 1;
      poner(d.readUInt16LE(0), d.readUInt16LE(2), alto ? d.toString('utf16le', 9, 9 + cch * 2) : d.toString('latin1', 9, 9 + cch));
    }
  }
  if (sstTrozos) sst = leerSst(sstTrozos);
  if (!filas.length) throw new XlsError('El Excel no tiene datos en la primera hoja');
  return filas;
}
