// Lee el texto de una foto (tickets) en el mismo celular. La primera vez baja el lector (unos 5 MB); después queda guardado.
const CDN = 'https://cdn.jsdelivr.net/npm/', LIB = CDN + 'tesseract.js@5.1.1/dist/tesseract.min.js';
let lector = null;
const script = (src) => new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); mal(new Error('sin señal para bajar el lector')); }; document.head.append(s); });
async function preparar(archivo, max = 2000) { // tamaño que lee bien sin tardar
  const img = await createImageBitmap(archivo).catch(() => null); if (!img) return archivo;
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext('2d'); x.filter = 'grayscale(1) contrast(1.15)'; x.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob((b) => ok(b || archivo), 'image/jpeg', 0.92));
}
export async function leerTexto(archivo) {
  if (!window.Tesseract) await script(LIB);
  lector ||= window.Tesseract.createWorker('spa', 1, { workerPath: CDN + 'tesseract.js@5.1.1/dist/worker.min.js', corePath: CDN + 'tesseract.js-core@5.1.1', langPath: CDN + '@tesseract.js-data/spa@1.0.0/4.0.0_best_int' })
    .catch((e) => { lector = null; throw e; });
  const { data } = await (await lector).recognize(await preparar(archivo));
  return data.text || '';
}
