-- 018: La vista de partidas también da la clave (para ligar el presupuesto de un proveedor, ej. 001). Repetible.
create or replace view v_partidas_detalle with (security_invoker = true) as
select pa.id as partida_id, pa.empresa_id, pa.presupuesto_id, pr.proyecto_id, pr.estado as estado_presupuesto, pr.version,
       pa.concepto_id, co.nombre as concepto, co.etapa, pa.descripcion, pa.unidad, pa.cantidad, pa.precio_unitario, pa.importe, pa.orden,
       g.cantidad_generada, g.renglones as renglones_generador,
       a.pu_apu, a.materiales, a.mano_obra, a.equipo, a.renglones as renglones_apu, pa.clave
  from partidas pa
  join presupuestos pr on pr.id = pa.presupuesto_id
  left join conceptos_obra co on co.id = pa.concepto_id
  left join lateral (select round(sum(cantidad), 4) as cantidad_generada, count(*) as renglones from generadores where partida_id = pa.id) g on true
  left join lateral (select round(sum(importe), 2) as pu_apu, round(sum(importe) filter (where tipo = 'material'), 2) as materiales,
                            round(sum(importe) filter (where tipo = 'mano_obra'), 2) as mano_obra, round(sum(importe) filter (where tipo = 'equipo'), 2) as equipo,
                            count(*) as renglones from insumos_apu where partida_id = pa.id) a on true
 where pr.archivado_en is null;
grant select on v_partidas_detalle to authenticated;
