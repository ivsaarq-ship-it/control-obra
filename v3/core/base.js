// Conexión con la base (la misma de la v2, con la misma sesión) y errores en palabras claras.
export const sb = window.supabase.createClient('https://idqajsltwhhpfhfbvcfm.supabase.co', 'sb_publishable_5TKGusExaCXy3lBD4C-scg_rTn0rZhA', {
  auth: { experimental: { passkey: true }, persistSession: true, detectSessionInUrl: true },
});
export async function q(consulta) { const { data, error } = await consulta; if (error) throw error; return data; }
export const uuid = () => crypto.randomUUID();
// La base entrega máximo 1000 filas por consulta: se piden por tramos hasta tenerlas todas. La consulta debe ir ordenada.
export async function todo(consulta) {
  const filas = [];
  for (let i = 0; ; i += 1000) { const t = await q(consulta().range(i, i + 999)); filas.push(...t); if (t.length < 1000) return filas; }
}
// Listas largas de ids, de 100 en 100.
export async function porPartes(ids, consulta) {
  const partes = []; for (let i = 0; i < ids.length; i += 100) partes.push(ids.slice(i, i + 100));
  return (await Promise.all(partes.map((p) => todo(() => consulta(p))))).flat();
}
// Un cambio que la base no deja hacer puede regresar vacío y sin error: aquí se detecta.
export async function cambiar(consulta) { const r = await q(consulta.select('id')); if (!r || !r.length) throw new Error('No se guardó: la base no dejó hacer el cambio.'); return r; }
export function mensaje(e) {
  const m = (e && e.message) || String(e);
  if (/failed to fetch|networkerror|network|load failed/i.test(m) || navigator.onLine === false) return 'Sin conexión. Intenta otra vez con señal.';
  if (/row-level security|permission denied|JWT/i.test(m)) return 'No tienes permiso o se cerró tu sesión.';
  return m;
}
// Memoria del celular. «co2:» es la de la app actual: se comparte la obra abierta entre las dos.
export const memoria = {
  leer(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  guardar(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin espacio */ } },
  limpiar(inicio) { try { Object.keys(localStorage).filter((k) => k.startsWith(inicio)).forEach((k) => localStorage.removeItem(k)); } catch (e) { /* sin acceso */ } },
};
