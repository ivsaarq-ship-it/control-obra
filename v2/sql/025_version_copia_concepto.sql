-- "Nueva versión" ahora copia también el concepto de cada partida (antes se perdía el vínculo con el costo por concepto).
create or replace function nueva_version_presupuesto(p_origen uuid, p_nombre text default null) returns uuid
language plpgsql set search_path = public as $$
declare v_o presupuestos; v_nuevo uuid := gen_random_uuid();
begin
  select * into v_o from presupuestos where id = p_origen;
  if v_o.id is null then raise exception 'Presupuesto no encontrado.'; end if;
  insert into presupuestos (id, empresa_id, proyecto_id, version, nombre)
  values (v_nuevo, v_o.empresa_id, v_o.proyecto_id,
          (select max(version) + 1 from presupuestos where proyecto_id = v_o.proyecto_id),
          coalesce(p_nombre, v_o.nombre));
  insert into partidas (empresa_id, presupuesto_id, local_id, capitulo, clave, descripcion, unidad, cantidad, precio_unitario, orden, concepto_id)
  select empresa_id, v_nuevo, local_id, capitulo, clave, descripcion, unidad, cantidad, precio_unitario, orden, concepto_id
    from partidas where presupuesto_id = p_origen;
  return v_nuevo;
end $$;
