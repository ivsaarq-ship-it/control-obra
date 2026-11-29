begin;

-- La compra rápida también guarda el concepto de cada renglón.
create or replace function registrar_compra_rapida(p jsonb) returns uuid
language plpgsql set search_path = public as $$
declare
  v_compra uuid := coalesce((p->>'id')::uuid, gen_random_uuid());
  v_proy uuid := (p->>'proyecto_id')::uuid;
  v_emp uuid; v_prov uuid := (p->>'proveedor_id')::uuid; v_mat uuid; v_linea uuid; l jsonb;
  v_pago numeric := coalesce((p->>'pago_monto')::numeric, 0);
begin
  if exists (select 1 from compras where id = v_compra) then return v_compra; end if;
  select empresa_id into v_emp from proyectos where id = v_proy;
  if v_emp is null then raise exception 'Proyecto no encontrado.'; end if;
  if jsonb_array_length(coalesce(p->'lineas', '[]'::jsonb)) = 0 then raise exception 'Agrega al menos un renglón.'; end if;
  if v_prov is null and coalesce(trim(p->>'proveedor_nombre'), '') <> '' then
    select id into v_prov from proveedores
     where empresa_id = v_emp and lower(trim(nombre)) = lower(trim(p->>'proveedor_nombre')) and archivado_en is null limit 1;
    if v_prov is null then
      insert into proveedores (empresa_id, nombre) values (v_emp, trim(p->>'proveedor_nombre')) returning id into v_prov;
    end if;
  end if;
  insert into compras (id, empresa_id, proyecto_id, proveedor_id, fecha, folio, precios_incluyen_iva, notas)
  values (v_compra, v_emp, v_proy, v_prov, coalesce((p->>'fecha')::date, current_date), p->>'folio',
          coalesce((p->>'precios_incluyen_iva')::boolean, true), p->>'notas');
  for l in select * from jsonb_array_elements(p->'lineas') loop
    v_mat := (l->>'material_id')::uuid;
    if v_mat is null and coalesce((l->>'es_material')::boolean, false) then
      select id into v_mat from materiales
       where empresa_id = v_emp and lower(trim(nombre)) = lower(trim(l->>'descripcion'))
         and lower(trim(unidad)) = lower(trim(coalesce(l->>'unidad', 'pza'))) and archivado_en is null limit 1;
      if v_mat is null then
        insert into materiales (empresa_id, nombre, unidad) values (v_emp, trim(l->>'descripcion'), trim(coalesce(l->>'unidad', 'pza'))) returning id into v_mat;
      end if;
    end if;
    insert into compra_lineas (empresa_id, compra_id, material_id, descripcion, unidad, cantidad, precio_unitario, local_id, partida_id, concepto_id)
    values (v_emp, v_compra, v_mat, l->>'descripcion', l->>'unidad', (l->>'cantidad')::numeric, (l->>'precio_unitario')::numeric,
            (l->>'local_id')::uuid, (l->>'partida_id')::uuid, (l->>'concepto_id')::uuid)
    returning id into v_linea;
    if coalesce((p->>'ya_llego')::boolean, false) then
      insert into recepciones (empresa_id, compra_linea_id, cantidad, local_id, fecha)
      values (v_emp, v_linea, (l->>'cantidad')::numeric, (l->>'local_id')::uuid, coalesce((p->>'fecha')::date, current_date));
    end if;
  end loop;
  if v_pago <> 0 then
    insert into pagos (empresa_id, proyecto_id, compra_id, monto, metodo, caja_id, fecha)
    values (v_emp, v_proy, v_compra, v_pago, p->>'pago_metodo', (p->>'caja_id')::uuid, coalesce((p->>'fecha')::date, current_date));
  end if;
  if coalesce(p->>'comprobante_tipo', '') <> '' then
    insert into documentos (empresa_id, compra_id, tipo, folio, fecha, total, archivo_url, archivo_nombre)
    values (v_emp, v_compra, p->>'comprobante_tipo', p->>'folio', coalesce((p->>'fecha')::date, current_date),
            (p->>'comprobante_total')::numeric, p->>'archivo_url', p->>'archivo_nombre');
  end if;
  return v_compra;
end $$;

commit;
