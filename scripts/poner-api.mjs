// Escribe la dirección del servidor (variable API_URL) en la versión de producción.
import { readFileSync, writeFileSync } from 'node:fs';

const url = (process.env.API_URL ?? '').trim();
if (!/^https:\/\/[\w.-]+(:\d+)?\/api$/.test(url)) {
  console.error('API_URL debe ser como https://mi-servidor.onrender.com/api');
  process.exit(1);
}
const archivo = new URL('../src/environments/environment.production.ts', import.meta.url);
writeFileSync(archivo, readFileSync(archivo, 'utf8').replace(/apiUrl: '.*'/, `apiUrl: '${url}'`));
