// Generador de ficheros .xls (BIFF8 en contenedor OLE2) para las pruebas del lector (server/xls.js).
// Solo escribe lo que el lector entiende: textos (SST, con CONTINUE si hace falta), números (NUMBER, RK, MULRK).

const rec = (id, data = Buffer.alloc(0)) => {
  const h = Buffer.alloc(4);
  h.writeUInt16LE(id, 0);
  h.writeUInt16LE(data.length, 2);
  return Buffer.concat([h, data]);
};
const u16 = (n) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const f64 = (n) => { const b = Buffer.alloc(8); b.writeDoubleLE(n); return b; };

const bof = (tipo) => rec(0x0809, Buffer.concat([u16(0x0600), u16(tipo), u16(0x0dbb), u16(0x07cc), u32(0), u32(0x06)]));

/** SST con las cadenas dadas, partido en CONTINUE cuando un trozo pasa de `limite` bytes (para forzar los cortes). */
function sst(cadenas, limite = 8000) {
  const trozos = [];
  let cur = Buffer.concat([u32(cadenas.length), u32(cadenas.length)]);
  for (const s of cadenas) {
    const alto = /[^\x00-\xff]/.test(s) ? 1 : 0; // fuera de latin1 -> UTF-16
    const cab = Buffer.concat([u16(s.length), Buffer.from([alto])]);
    if (cur.length + cab.length + (alto ? 2 : 1) > limite) { trozos.push(cur); cur = Buffer.alloc(0); }
    cur = Buffer.concat([cur, cab]);
    const bytes = alto ? Buffer.from(s, 'utf16le') : Buffer.from(s, 'latin1');
    const ancho = alto ? 2 : 1;
    for (let i = 0; i < s.length; i++) {
      if (cur.length + ancho > limite) { trozos.push(cur); cur = Buffer.from([alto]); } // el trozo nuevo empieza con su byte «alto»
      cur = Buffer.concat([cur, bytes.subarray(i * ancho, (i + 1) * ancho)]);
    }
  }
  trozos.push(cur);
  return Buffer.concat(trozos.map((t, i) => rec(i === 0 ? 0x00fc : 0x003c, t)));
}

const rk = (n) => { // entero de 30 bits (marca 2) o, con decimales, ×100 (marcas 3)
  if (Number.isInteger(n)) return u32(((n << 2) | 2) >>> 0);
  return u32((Math.round(n * 100) << 2 | 3) >>> 0);
};

/**
 * celdas: array de filas; cada celda: string, number (NUMBER), { rk: n } (RK), null/undefined (vacía).
 * Una fila con { mulrk: [n, n, n] } en su primera posición escribe un MULRK.
 */
export function libro(celdas, { limiteSst = 8000 } = {}) {
  const textos = [];
  const idx = (s) => { let i = textos.indexOf(s); if (i < 0) { i = textos.length; textos.push(s); } return i; };
  const hoja = [bof(0x0010)];
  celdas.forEach((fila, r) => {
    fila.forEach((c, k) => {
      if (c == null) return;
      if (typeof c === 'string') hoja.push(rec(0x00fd, Buffer.concat([u16(r), u16(k), u16(0), u32(idx(c))])));
      else if (typeof c === 'number') hoja.push(rec(0x0203, Buffer.concat([u16(r), u16(k), u16(0), f64(c)])));
      else if (c.rk !== undefined) hoja.push(rec(0x027e, Buffer.concat([u16(r), u16(k), u16(0), rk(c.rk)])));
      else if (c.mulrk) {
        const celdasRk = c.mulrk.map((n) => Buffer.concat([u16(0), rk(n)]));
        hoja.push(rec(0x00bd, Buffer.concat([u16(r), u16(k), ...celdasRk, u16(k + c.mulrk.length - 1)])));
      }
    });
  });
  hoja.push(rec(0x000a));
  return Buffer.concat([bof(0x0005), sst(textos, limiteSst), rec(0x000a), ...hoja]);
}

/** Mete el flujo «Workbook» en un contenedor OLE2. `pequeno` -> mini-flujo (< 4096 bytes); si no, sectores normales. */
export function contenedor(workbook, { pequeno = false } = {}) {
  const S = 512;
  const FIN = 0xfffffffe, LIBRE = 0xffffffff, FATSECT = 0xfffffffd;
  const entrada = (nombre, tipo, inicio, tam, hijo = LIBRE) => {
    const e = Buffer.alloc(128);
    e.write(nombre, 0, 'utf16le');
    e.writeUInt16LE((nombre.length + 1) * 2, 64);
    e[66] = tipo;
    e[67] = 1;
    e.writeUInt32LE(LIBRE, 68); e.writeUInt32LE(LIBRE, 72); e.writeUInt32LE(hijo >>> 0, 76);
    e.writeUInt32LE(inicio >>> 0, 116); e.writeUInt32LE(tam, 120);
    return e;
  };
  const relleno = (b, tam) => Buffer.concat([b, Buffer.alloc((tam - (b.length % tam)) % tam)]);
  let fatEntradas; let dir; let datos; let miniFat = null; let miniInicio = FIN;
  if (pequeno) {
    if (workbook.length >= 4096) throw new Error('Demasiado grande para el mini-flujo');
    const miniSectores = Math.ceil(workbook.length / 64);
    const mini = relleno(workbook, 64);
    const miniChain = Array.from({ length: miniSectores }, (_, i) => (i === miniSectores - 1 ? FIN : i + 1));
    miniFat = Buffer.alloc(S, 0xff);
    miniChain.forEach((v, i) => miniFat.writeUInt32LE(v >>> 0, i * 4));
    const contenedorMini = relleno(mini, S);
    const nSecMini = contenedorMini.length / S;
    // sectores: 0 FAT, 1 directorio, 2 miniFAT, 3.. mini-flujo (contenedor de la raíz)
    fatEntradas = [FATSECT, FIN, FIN, ...Array.from({ length: nSecMini }, (_, i) => (i === nSecMini - 1 ? FIN : 4 + i))];
    miniInicio = 3;
    dir = Buffer.concat([entrada('Root Entry', 5, 3, mini.length, 1), entrada('Workbook', 2, 0, workbook.length)]);
    datos = [miniFat, contenedorMini];
  } else {
    // Por norma, un flujo de menos de 4096 bytes va al mini-flujo: si no llega, se rellena con ceros (tras el EOF).
    if (workbook.length < 4096) workbook = Buffer.concat([workbook, Buffer.alloc(4096 - workbook.length)]);
    const wb = relleno(workbook, S);
    const n = wb.length / S;
    fatEntradas = [FATSECT, FIN, ...Array.from({ length: n }, (_, i) => (i === n - 1 ? FIN : 3 + i))];
    dir = Buffer.concat([entrada('Root Entry', 5, FIN, 0, 1), entrada('Workbook', 2, 2, workbook.length)]);
    datos = [wb];
  }
  const fat = Buffer.alloc(S, 0xff);
  fatEntradas.forEach((v, i) => fat.writeUInt32LE(v >>> 0, i * 4));
  const cab = Buffer.alloc(S, 0);
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(cab, 0);
  cab.writeUInt16LE(0x3e, 24); cab.writeUInt16LE(3, 26); cab.writeUInt16LE(0xfffe, 28);
  cab.writeUInt16LE(9, 30); cab.writeUInt16LE(6, 32);
  cab.writeUInt32LE(1, 44); cab.writeUInt32LE(1, 48); cab.writeUInt32LE(4096, 56);
  cab.writeUInt32LE(pequeno ? 2 : FIN, 60); cab.writeUInt32LE(pequeno ? 1 : 0, 64);
  cab.writeUInt32LE(FIN, 68); cab.writeUInt32LE(0, 72);
  for (let i = 0; i < 109; i++) cab.writeUInt32LE(i === 0 ? 0 : LIBRE, 76 + i * 4);
  // (miniInicio solo documenta dónde va el contenedor del mini-flujo)
  void miniInicio;
  return Buffer.concat([cab, fat, relleno(dir, S), ...datos]);
}
