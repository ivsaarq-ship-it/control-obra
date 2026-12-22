// Antes de publicar: sube la versión y anota la huella de cada archivo en sw.js.
// Uso: node v3/herramientas/version.mjs [número]   ·   sin número deja la misma versión y solo renueva las huellas.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
const raiz = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), leer = (f) => fs.readFileSync(path.join(raiz, f), 'utf8');
const usados = [], seguir = (f) => { if (usados.includes(f)) return; usados.push(f); for (const m of leer(f).matchAll(/from '(\.[^']+)'/g)) seguir(path.posix.join(path.posix.dirname(f), m[1])); };
const nueva = process.argv[2] || leer('main.js').match(/VERSION = '(\d+)'/)[1];
fs.writeFileSync(path.join(raiz, 'main.js'), leer('main.js').replace(/VERSION = '\d+'/, `VERSION = '${nueva}'`));
seguir('main.js');
const huellas = Object.fromEntries(['index.html', 'manifest.json', 'ui/estilos.css', ...usados.sort()].map((f) => [f, crypto.createHash('sha256').update(fs.readFileSync(path.join(raiz, f))).digest('hex').slice(0, 16)]));
const lista = Object.entries(huellas).map(([f, h]) => `  '${f}': '${h}',`).join('\n');
fs.writeFileSync(path.join(raiz, 'sw.js'), leer('sw.js').replace(/VERSION = '\d+'/, `VERSION = '${nueva}'`).replace(/const ARCHIVOS = \{[\s\S]*?\};/, `const ARCHIVOS = {\n${lista}\n};`));
console.log(`Versión ${nueva}, ${Object.keys(huellas).length} archivos`);
