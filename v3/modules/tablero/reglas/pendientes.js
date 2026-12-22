// Mezcla lo que falta por subir con lo que ya se leyó, para que lo capturado se vea de inmediato, haya o no señal.
// Aplicar dos veces la misma captura no cambia nada: si la base ya la trae, se respeta la de la base.
import { recientes, nombreCompra } from '../../gastos/esquema/gastos.js';
import { centavos, sinAcentos } from '../../../core/formato.js';
const n = (x) => Number(x || 0);

export function conPendientes(todo, ops) {
  if (!ops.length || !todo) return todo;
  const t = JSON.parse(JSON.stringify(todo));
  for (const op of ops) { try { aplicar(t, op); } catch (e) { console.warn('No se pudo mostrar una captura pendiente', e); } }
  for (const d of t.obras) d.gastos.sort(recientes);
  return t;
}
const obra = (t, id) => t.obras.find((d) => d.obra.id === id);
const mismo = (a, b) => sinAcentos(a).trim() === sinAcentos(b).trim();
// Partida escrita a mano: se muestra con una clave provisional hasta que la base le ponga la suya.
function concepto(d, id, nombre) {
  if (id || !nombre) return id || null;
  let c = d.conceptos.find((x) => mismo(x.nombre, nombre));
  if (!c) { c = { id: 'nuevo:' + sinAcentos(nombre).trim(), nombre: nombre.trim(), orden: 1e5, avance: 0 }; d.conceptos.push(c); }
  return c.id;
}
const deGasto = (d, id) => d.gastos.filter((g) => (g.compraId || g.id) === id);

function aplicar(t, op) {
  const h = op.hacer, marca = op.subida ? {} : { porSubir: true, rechazo: op.error || null };
  if (h.tipo === 'funcion') return funciones[h.nombre](t, op, h.datos, marca);
  if (h.tipo === 'foto') {
    const f = h.fila, d = obra(t, f.proyecto_id); if (!d) return;
    if (f.tipo === 'ticket') { for (const g of deGasto(d, f.compra_id || f.pago_id)) g.ticket = f.ruta; }
    else if (!d.fotos.some((x) => x.id === f.id)) d.fotos.unshift({ id: f.id, ruta: f.ruta, fecha: f.fecha, nota: null, conceptoId: f.concepto_id });
    return;
  }
  if (h.tabla === 'asistencias') {
    const k = h.fila || h.donde;
    t.asistencias = t.asistencias.filter((a) => !(a.personaId === k.trabajador_id && a.fecha === k.fecha));
    if (h.tipo === 'poner') t.asistencias.push({ personaId: k.trabajador_id, obraId: k.proyecto_id, fecha: k.fecha, valor: n(k.valor), extra: n(k.extra) });
    return;
  }
  if (h.tipo === 'crear') return crear[h.tabla](t, h.fila);
  if (h.tipo === 'cambiar') return cambiar[h.tabla](t, h.clave, h.fila);
}

const crear = {
  avances_obra(t, f) { const c = obra(t, f.proyecto_id).conceptos.find((x) => x.id === f.concepto_id); if (c) c.avance = n(f.avance); },
  cambios(t, f) {
    const d = obra(t, f.proyecto_id); if (d.extras.some((x) => x.id === f.id)) return;
    d.extras.unshift({ id: f.id, obraId: f.proyecto_id, partidaId: null, texto: f.descripcion, monto: n(f.importe), fecha: new Date().toISOString(), cobradoEn: null, estado: f.estado });
    if (f.estado === 'aprobado') d.vigente = centavos(d.vigente + n(f.importe));
  },
  trabajadores(t, f) { if (!t.personas.some((x) => x.id === f.id)) t.personas.push({ id: f.id, nombre: f.nombre, oficio: f.oficio, sueldo: f.sueldo_diario, archivada: false }); },
  proyectos(t, f) { if (!obra(t, f.id)) t.obras.push({ obra: { id: f.id, nombre: f.nombre, ubicacion: f.ubicacion, empresaId: f.empresa_id }, vigente: 0, partidas: [], conceptos: [], gastos: [], extras: [], fotos: [] }); },
};
const cambiar = {
  cambios(t, id, f) {
    for (const d of t.obras) for (const x of d.extras) if (x.id === id) {
      if (f.estado && x.estado === 'pendiente') { x.estado = f.estado; if (f.estado === 'aprobado') d.vigente = centavos(d.vigente + x.monto); }
      if ('cobrado_en' in f) { x.cobradoEn = f.cobrado_en; x.estado = f.cobrado_en ? 'cobrado' : 'aprobado'; }
    }
  },
  proyectos(t, id, f) { if (f.archivado_en) t.obras = t.obras.filter((d) => d.obra.id !== id); else Object.assign(obra(t, id).obra, f); },
  trabajadores(t, id, f) { const p = t.personas.find((x) => x.id === id); if (p) { if ('nombre' in f) p.nombre = f.nombre; if ('sueldo_diario' in f) p.sueldo = f.sueldo_diario; if ('archivado_en' in f) p.archivada = !!f.archivado_en; } },
  contratos_mano_obra(t, id, f) { const k = t.tratos.find((x) => x.id === id); if (k && 'monto_contratado' in f) k.monto = n(f.monto_contratado); },
};

const sumarTrato = (t, g, monto) => { const k = t.tratos.find((x) => x.id === g.contratoId); if (k) k.pagado = centavos(k.pagado + monto); return k; };
const funciones = {
  registrar_gasto(t, op, { p }, marca) {
    const d = obra(t, p.proyecto_id); if (!d || deGasto(d, p.id).length) return;
    const base = { id: p.id, obraId: p.proyecto_id, fecha: p.fecha, creado: new Date(op.creado || Date.now()).toISOString(), conceptoId: concepto(d, p.concepto_id, p.concepto_nuevo), partidaId: null, notas: p.notas, ticket: null, cajaId: p.caja_id, tipo: p.tipo, ...marca };
    if (p.tipo === 'gasto') { d.gastos.push({ ...base, clase: 'materiales', compraId: p.id, que: p.concepto, quien: p.proveedor, monto: n(p.monto), folio: p.folio, renglones: [{ id: null, texto: p.concepto, cantidad: 1, unidad: null, monto: n(p.monto) }], debe: p.pagado ? 0 : n(p.monto) }); return; }
    const deTrato = t.tratos.find((x) => x.id === p.contrato_id), nombre = deTrato ? deTrato.nombre : (op.ver && op.ver.persona && op.ver.persona.nombre) || p.persona || 'Persona', personaId = deTrato ? deTrato.personaId : p.trabajador_id;
    let k = deTrato || t.tratos.find((x) => x.obraId === p.proyecto_id && mismo(x.nombre, nombre) && (p.tipo === 'raya' ? !x.destajo : x.destajo && !x.cerrado));
    if (!k) { k = { id: 'nuevo:' + p.id, obraId: p.proyecto_id, personaId, nombre, destajo: p.tipo !== 'raya', monto: n(p.trato), pagado: 0, cerrado: false, prestado: 0 }; t.tratos.push(k); }
    if (p.trato != null && k.destajo) k.monto = n(p.trato);
    k.pagado = centavos(k.pagado + n(p.monto)); if (p.tipo === 'finiquito') k.cerrado = true;
    d.gastos.push({ ...base, clase: p.tipo === 'raya' ? 'mano' : 'sub', que: nombre, quien: null, monto: n(p.monto), debe: 0, contratoId: k.id, personaId });
  },
  corregir_gasto(t, op, { p }, marca) {
    for (const d of t.obras) for (const g of deGasto(d, p.id)) {
      Object.assign(g, marca);
      if ('concepto_id' in p || 'concepto_nuevo' in p) { g.conceptoId = concepto(d, p.concepto_id, p.concepto_nuevo); g.partidaId = null; }
      if (p.fecha) g.fecha = p.fecha;
      if ('notas' in p) g.notas = p.notas;
      if (p.caja_id) g.cajaId = p.caja_id;
      if (g.compraId) {
        if ('proveedor' in p) g.quien = p.proveedor || null;
        if ('folio' in p) g.folio = p.folio || null;
        if (p.renglones) g.renglones = p.renglones.map((r) => ({ id: r.id || null, texto: r.texto, cantidad: n(r.cantidad) || 1, unidad: r.unidad || null, monto: n(r.monto) }));
        else { if (p.concepto) g.renglones[0].texto = p.concepto; if (p.monto != null) g.renglones[0].monto = n(p.monto); }
        g.que = nombreCompra(g.renglones); g.monto = centavos(g.renglones.reduce((s, r) => s + r.monto, 0));
        if ('pagado' in p) g.debe = p.pagado ? 0 : g.monto;
      } else {
        const antes = g.monto; if (p.monto != null) g.monto = n(p.monto); sumarTrato(t, g, g.monto - antes);
        if (p.tipo) g.tipo = p.tipo;
        if (op.ver && op.ver.persona) g.que = op.ver.persona.nombre;
        g.id = p.nuevo_id;
      }
    }
  },
  cancelar_gasto(t, op, { p_id: id }) {
    for (const d of t.obras) { for (const g of deGasto(d, id)) if (g.contratoId) { const k = sumarTrato(t, g, -g.monto); if (k && g.tipo === 'finiquito') k.cerrado = false; } d.gastos = d.gastos.filter((g) => (g.compraId || g.id) !== id); }
  },
  pagar_compra(t, op, { p_compra: id }) { for (const d of t.obras) for (const g of deGasto(d, id)) g.debe = 0; },
  guardar_presupuesto(t, op, { p }) {
    const d = obra(t, p.proyecto_id); if (!d) return;
    const antes = d.partidas.reduce((s, r) => s + r.importe, 0), extras = d.vigente - antes; let orden = 0;
    const casa = (cap) => { if (cap.concepto_id) return cap.concepto_id; const r = d.partidas.find((x) => mismo(x.capitulo, cap.nombre) && x.conceptoId); return r ? r.conceptoId : concepto(d, null, cap.nombre); };
    d.partidas = p.capitulos.flatMap((cap) => { const c = casa(cap); return cap.partidas.map((r) => ({ id: `${p.id}:${orden}`, capitulo: cap.nombre, clave: r.clave || null, texto: r.texto, unidad: r.unidad || null, cantidad: n(r.cantidad), pu: n(r.pu), importe: centavos(n(r.cantidad) * n(r.pu)), conceptoId: r.concepto_id || c, orden: orden++ })); });
    d.vigente = centavos(d.partidas.reduce((s, r) => s + r.importe, 0) + extras);
  },
};
