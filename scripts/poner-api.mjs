// Escribe en la versión de producción la dirección del servidor (API_URL) y si es de pruebas (MODO_PRUEBAS).
import { readFileSync, writeFileSync } from 'node:fs';

const url = (process.env.API_URL ?? '').trim().replace(/\/+$/, '').replace(/(?<!\/api)$/, '/api');
if (!/^https:\/\/[\w.-]+(:\d+)?\/api$/.test(url)) {
  console.error('API_URL debe ser como https://mi-servidor.onrender.com/api');
  process.exit(1);
}
const archivo = new URL('../src/environments/environment.production.ts', import.meta.url);
const pruebas = process.env.MODO_PRUEBAS === 'true';
writeFileSync(
  archivo,
  readFileSync(archivo, 'utf8')
    .replace(/apiUrl: '.*'/, `apiUrl: '${url}'`)
    .replace(/pruebas: (true|false)/, `pruebas: ${pruebas}`),
);
