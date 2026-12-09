// Peticiones HTTP salientes con timeout y mensajes de error claros.

export class FetchError extends Error {
  constructor(message, { status, cause } = {}) {
    super(message);
    this.name = 'FetchError';
    this.status = status;
    if (cause) this.cause = cause;
  }
}

const TLS_CODES = new Set([
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
  'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
  'SELF_SIGNED_CERT_IN_CHAIN',
  'CERT_HAS_EXPIRED',
  'DEPTH_ZERO_SELF_SIGNED_CERT',
]);

/** Hace la petición y devuelve la respuesta si es 2xx; si no, un FetchError con un mensaje claro. */
async function pedir(url, { timeoutMs, headers, body, accept }) {
  let res;
  try {
    // Con `body` (un objeto) se hace un POST con ese JSON; sin él, un GET.
    res = await fetch(url, {
      ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }),
      headers: { Accept: accept, ...(body === undefined ? {} : { 'Content-Type': 'application/json; charset=UTF-8' }), ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const code = err?.cause?.code;
    if (code && TLS_CODES.has(code)) {
      throw new FetchError(
        `Error de certificado TLS al conectar con ${new URL(url).host} (${code}). ` +
          'Prueba a arrancar con NODE_OPTIONS=--use-system-ca o define NODE_EXTRA_CA_CERTS ' +
          'con el certificado intermedio (ver README).',
        { cause: err },
      );
    }
    if (err?.name === 'TimeoutError') {
      throw new FetchError(`Tiempo de espera agotado (${timeoutMs} ms) con ${new URL(url).host}`, { cause: err });
    }
    throw new FetchError(`No se pudo conectar con ${new URL(url).host}: ${code ?? err.message}`, { cause: err });
  }
  if (!res.ok) {
    // Si responde Cloudflare (protección de bots/seguridad), su identificador permite al dueño del servidor
    // buscar en sus registros qué regla ha cortado la petición.
    const ray = res.headers.get('cf-ray');
    const server = res.headers.get('server');
    const detail = ray ? ` (Cloudflare, Ray ID ${ray})` : server ? ` (${server})` : '';
    throw new FetchError(`${new URL(url).host} respondió ${res.status}${detail}`, { status: res.status });
  }
  return res;
}

export async function fetchJson(url, { timeoutMs = 30000, headers = {}, body } = {}) {
  const res = await pedir(url, { timeoutMs, headers, body, accept: 'application/json' });
  const text = await res.text();
  try {
    // La API del Ministerio a veces antepone un BOM.
    return JSON.parse(text.replace(/^﻿/, ''));
  } catch (err) {
    throw new FetchError(`Respuesta no válida (no es JSON) de ${new URL(url).host}`, { cause: err });
  }
}

/** Descarga un fichero binario (Excel, zip…). `maxBytes` corta respuestas absurdamente grandes. */
export async function fetchBuffer(url, { timeoutMs = 60000, headers = {}, maxBytes = 50 * 1024 * 1024 } = {}) {
  const res = await pedir(url, { timeoutMs, headers, accept: '*/*' });
  const declarado = Number(res.headers.get('content-length'));
  if (declarado > maxBytes) throw new FetchError(`${new URL(url).host}: el fichero es demasiado grande (${declarado} bytes)`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > maxBytes) throw new FetchError(`${new URL(url).host}: el fichero es demasiado grande (${buf.length} bytes)`);
  return buf;
}

/** Ejecuta `fn` sobre cada elemento con un máximo de `limit` tareas a la vez. */
export async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
