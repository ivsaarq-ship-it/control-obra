-- Registrar, corregir y cancelar gastos en una sola operación, y guardar el presupuesto completo como versión nueva.
-- Respetan los permisos de quien llama (security invoker + RLS). Nada se borra: corregir un pago cancela el anterior con motivo y crea el nuevo.
-- Reintentar no duplica: cada registro trae su clave desde el celular.

-- Comprobante de una raya, anticipo o finiquito (las compras ya usan compra_id).
alter table fotos_obra add column if not exists pago_id uuid references pagos_mano_obra(id) on delete restrict;
create index if not exists i_fotos_obra_pago on fotos_obra (pago_id) where pago_id is not null;

-- ───────── Piezas ─────────
-- Partida elegida (id) o escrita (nombre). Si el nombre no existe en la obra, la crea.
create or replace function concepto_para(p_proyecto uuid, p_id uuid, p_nombre text) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid; v_emp uuid; v_nom text := nullif(trim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g')), '');
begin
  if p_id is not null then
    select id into v_id from conceptos_obra where id = p_id and proyecto_id = p_proyecto;
    if v_id is null then raise exception 'Esa partida no es de esta obra.'; end if;
    return v_id;
  end if;
  if v_nom is null then return null; end if;
  select id into v_id from conceptos_obra where proyecto_id = p_proyecto and lower(trim(nombre)) = lower(v_nom) order by archivado_en nulls first limit 1;
  if v_id is not null then
    update conceptos_obra set archivado_en = null where id = v_id and archivado_en is not null;
    return v_id;
  end if;
  select empresa_id into v_emp from proyectos where id = p_proyecto;
  insert into conceptos_obra (empresa_id, proyecto_id, etapa, nombre, orden)
  values (v_emp, p_proyecto, 'otros', v_nom, (select coalesce(max(orden), 0) + 1 from conceptos_obra where proyecto_id = p_proyecto)) returning id into v_id;
  return v_id;
end $$;

-- Caja elegida o, si no se dice, «Mi bolsa».
create or replace function caja_para(p_empresa uuid, p_caja uuid) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  if p_caja is not null then
    select id into v_id from cajas where id = p_caja and empresa_id = p_empresa;
    if v_id is null then raise exception 'Esa caja no existe.'; end if;
    return v_id;
  end if;
  select id into v_id from cajas where empresa_id = p_empresa and archivado_en is null
   order by (lower(trim(nombre)) = 'mi bolsa') desc, (tipo = 'grande') desc, creado_en limit 1;
  if v_id is null then insert into cajas (empresa_id, nombre, tipo) values (p_empresa, 'Mi bolsa', 'chica') returning id into v_id; end if;
  return v_id;
end $$;

create or replace function proveedor_para(p_empresa uuid, p_nombre text) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid; v_nom text := nullif(trim(p_nombre), '');
begin
  if v_nom is null then return null; end if;
  select id into v_id from proveedores where empresa_id = p_empresa and lower(trim(nombre)) = lower(v_nom) order by archivado_en nulls first limit 1;
  if v_id is null then insert into proveedores (empresa_id, nombre) values (p_empresa, v_nom) returning id into v_id; end if;
  return v_id;
end $$;

-- Cantidad y precio que dan exactamente ese importe; si no se puede con 4 decimales, queda 1 × importe.
create or replace function cantidad_y_precio(p_cantidad numeric, p_monto numeric, out cantidad numeric, out precio numeric)
language plpgsql immutable as $$
begin
  cantidad := round(coalesce(p_cantidad, 1), 4); precio := round(p_monto, 4);
  if cantidad > 0 then
    precio := round(p_monto / cantidad, 4);
    if round(cantidad * precio, 2) = round(p_monto, 2) then return; end if;
  end if;
  cantidad := 1; precio := round(p_monto, 2);
end $$;

-- ───────── Registrar ─────────
-- p: id, proyecto_id, tipo (gasto|raya|anticipo|abono|finiquito), monto, fecha, concepto_id o concepto_nuevo, caja_id, notas
--    gasto: concepto o renglones [{texto, cantidad, unidad, monto}], proveedor, folio, metodo, pagado (true si no se dice)
--    persona: contrato_id, trabajador_id o persona (nombre); trato (monto total acordado); sueldo (por día, si es persona nueva)
create or replace function registrar_gasto(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := (p->>'id')::uuid; v_proy uuid := (p->>'proyecto_id')::uuid; v_emp uuid; v_tipo text := coalesce(p->>'tipo', 'gasto');
  v_monto numeric := round((p->>'monto')::numeric, 2); v_fecha date := coalesce((p->>'fecha')::date, (now() at time zone 'America/Mexico_City')::date);
  v_con uuid; v_caja uuid; v_trab uuid := (p->>'trabajador_id')::uuid; v_contrato uuid := (p->>'contrato_id')::uuid; v_nombre text := nullif(trim(p->>'persona'), '');
  v_lineas jsonb; v_total numeric; v_cerrado boolean; v_trato numeric := round((p->>'trato')::numeric, 2);
begin
  if v_id is null then raise exception 'Falta la clave del registro.'; end if;
  if v_tipo not in ('gasto', 'raya', 'anticipo', 'abono', 'finiquito') then raise exception 'No conozco el tipo %.', v_tipo; end if;
  if exists (select 1 from compras where id = v_id) or exists (select 1 from pagos_mano_obra where id = v_id) then return v_id; end if;
  select empresa_id into v_emp from proyectos where id = v_proy;
  if v_emp is null then raise exception 'No encontré la obra.'; end if;
  if not puede_escribir(v_emp) then raise exception 'Sin permiso.'; end if;
  v_con := concepto_para(v_proy, (p->>'concepto_id')::uuid, p->>'concepto_nuevo');

  if v_tipo = 'gasto' then
    v_lineas := case when jsonb_array_length(coalesce(p->'renglones', '[]'::jsonb)) > 0 then p->'renglones'
                     else jsonb_build_array(jsonb_build_object('texto', p->>'concepto', 'monto', v_monto)) end;
    if exists (select 1 from jsonb_array_elements(v_lineas) x where nullif(trim(x->>'texto'), '') is null) then raise exception 'Escribe qué compraste.'; end if;
    if exists (select 1 from jsonb_array_elements(v_lineas) x where coalesce((x->>'monto')::numeric, 0) = 0) then raise exception 'Escribe el monto.'; end if;
    select jsonb_agg(jsonb_build_object('descripcion', trim(x->>'texto'), 'unidad', nullif(trim(x->>'unidad'), ''), 'cantidad', c.cantidad, 'precio_unitario', c.precio, 'concepto_id', v_con)),
           sum(round(c.cantidad * c.precio, 2))
      into v_lineas, v_total
      from jsonb_array_elements(v_lineas) x cross join lateral cantidad_y_precio((x->>'cantidad')::numeric, (x->>'monto')::numeric) c;
    perform registrar_compra_rapida(jsonb_build_object('id', v_id, 'proyecto_id', v_proy, 'fecha', v_fecha, 'proveedor_id', proveedor_para(v_emp, p->>'proveedor'),
      'folio', nullif(trim(p->>'folio'), ''), 'notas', nullif(trim(p->>'notas'), ''), 'precios_incluyen_iva', true, 'lineas', v_lineas,
      'pago_monto', case when coalesce((p->>'pagado')::boolean, true) then v_total else 0 end, 'pago_metodo', coalesce(p->>'metodo', 'efectivo'),
      'caja_id', case when coalesce((p->>'pagado')::boolean, true) then caja_para(v_emp, (p->>'caja_id')::uuid) end));
    return v_id;
  end if;

  if v_monto is null or v_monto <= 0 then raise exception 'Escribe el monto.'; end if;
  v_caja := caja_para(v_emp, (p->>'caja_id')::uuid);
  if v_contrato is not null then
    select trabajador_id into v_trab from contratos_mano_obra where id = v_contrato and proyecto_id = v_proy and archivado_en is null;
    if v_trab is null then raise exception 'Ese trato no es de esta obra.'; end if;
  else
    if v_trab is null then
      if v_nombre is null then raise exception 'Escribe a quién le pagaste.'; end if;
      select id into v_trab from trabajadores where empresa_id = v_emp and lower(trim(nombre)) = lower(v_nombre) order by archivado_en nulls first limit 1;
      if v_trab is null then
        insert into trabajadores (empresa_id, nombre, sueldo_diario) values (v_emp, v_nombre, round((p->>'sueldo')::numeric, 2)) returning id into v_trab;
      else update trabajadores set archivado_en = null where id = v_trab and archivado_en is not null; end if;
    end if;
    -- Raya: su contrato por día o semana. Lo demás: su trato abierto en esta obra.
    select id into v_contrato from contratos_mano_obra where proyecto_id = v_proy and trabajador_id = v_trab and archivado_en is null
       and case when v_tipo = 'raya' then forma_pago in ('dia', 'semana') else forma_pago = 'destajo' and not finiquitado end order by creado_en desc limit 1;
    if v_contrato is null then
      insert into contratos_mano_obra (empresa_id, proyecto_id, trabajador_id, forma_pago, monto_contratado)
      values (v_emp, v_proy, v_trab, case when v_tipo = 'raya' then 'dia' else 'destajo' end,
              case when v_tipo = 'raya' then 0 else coalesce(v_trato, case when v_tipo = 'finiquito' then v_monto else 0 end) end) returning id into v_contrato;
    end if;
  end if;
  select finiquitado into v_cerrado from contratos_mano_obra where id = v_contrato for update;
  if v_cerrado and v_tipo in ('anticipo', 'abono', 'finiquito') then raise exception 'Ese trato ya está finiquitado.'; end if;
  if v_trato is not null and v_tipo <> 'raya' then update contratos_mano_obra set monto_contratado = v_trato where id = v_contrato and monto_contratado <> v_trato; end if;
  insert into pagos_mano_obra (id, empresa_id, contrato_id, caja_id, tipo, monto, fecha, notas, concepto_id)
  values (v_id, v_emp, v_contrato, v_caja, v_tipo, v_monto, v_fecha, nullif(trim(p->>'notas'), ''), v_con);
  if v_tipo = 'finiquito' then update contratos_mano_obra set finiquitado = true where id = v_contrato; end if;
  return v_id;
end $$;

-- ───────── Cancelar (queda en el historial con su motivo) ─────────
create or replace function cancelar_gasto(p_id uuid, p_motivo text default null) returns void
language plpgsql security invoker set search_path = public as $$
declare c compras; g pagos_mano_obra; s pagos; v_motivo text := coalesce(nullif(trim(p_motivo), ''), 'Cancelado desde la app');
begin
  select * into c from compras where id = p_id;
  if c.id is not null then
    if not puede_escribir(c.empresa_id) then raise exception 'Sin permiso.'; end if;
    if c.estado = 'cancelada' then return; end if;
    update recepciones r set cancelado_en = now(), motivo_cancelacion = v_motivo from compra_lineas l where l.id = r.compra_linea_id and l.compra_id = p_id and r.cancelado_en is null;
    update pagos set cancelado_en = now(), motivo_cancelacion = v_motivo where compra_id = p_id and cancelado_en is null;
    update compras set estado = 'cancelada', motivo_cancelacion = v_motivo where id = p_id;
    return;
  end if;
  select * into g from pagos_mano_obra where id = p_id;
  if g.id is not null then
    if not puede_escribir(g.empresa_id) then raise exception 'Sin permiso.'; end if;
    if g.cancelado_en is not null then return; end if;
    update pagos_mano_obra set cancelado_en = now(), motivo_cancelacion = v_motivo where id = p_id;
    if g.tipo = 'finiquito' then -- sin finiquito, el trato vuelve a quedar abierto
      update contratos_mano_obra set finiquitado = false where id = g.contrato_id and not exists (select 1 from pagos_mano_obra x where x.contrato_id = g.contrato_id and x.tipo = 'finiquito' and x.cancelado_en is null);
    end if;
    return;
  end if;
  select * into s from pagos where id = p_id and compra_id is null;
  if s.id is null then raise exception 'No encontré ese registro.'; end if;
  if not puede_escribir(s.empresa_id) then raise exception 'Sin permiso.'; end if;
  if s.cancelado_en is null then update pagos set cancelado_en = now(), motivo_cancelacion = v_motivo where id = p_id; end if;
end $$;

-- ───────── Corregir ─────────
-- p: id del gasto y solo lo que cambia. Compra: se corrige en su lugar. Pago a persona: cancela y crea otro con «nuevo_id».
create or replace function corregir_gasto(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_id uuid := (p->>'id')::uuid; v_nuevo uuid := (p->>'nuevo_id')::uuid; c compras; g pagos_mano_obra; k contratos_mano_obra; pg pagos; l compra_lineas; x jsonb;
  v_cambia_con boolean := p ? 'concepto_id' or p ? 'concepto_nuevo'; v_con uuid; v_antes numeric; v_despues numeric; v_pagado numeric; v_debe_pagar numeric; v_n int; v_vivos uuid[]; v_otra jsonb; r record; v_fecha date;
begin
  select * into c from compras where id = v_id for update;
  if c.id is not null then
    if not puede_escribir(c.empresa_id) then raise exception 'Sin permiso.'; end if;
    if c.estado <> 'abierta' then raise exception 'Esta compra está %: ya no se corrige.', c.estado; end if;
    if not c.precios_incluyen_iva and (p ? 'monto' or p ? 'renglones') then raise exception 'Esta compra se capturó sin IVA: cancélala y regístrala de nuevo.'; end if;
    if v_cambia_con then v_con := concepto_para(c.proyecto_id, (p->>'concepto_id')::uuid, p->>'concepto_nuevo'); end if;
    v_fecha := coalesce((p->>'fecha')::date, c.fecha);
    select comprometido, pagado into v_antes, v_pagado from v_compras_resumen where compra_id = v_id;
    update compras set fecha = v_fecha,
      proveedor_id = case when p ? 'proveedor' then proveedor_para(c.empresa_id, p->>'proveedor') else proveedor_id end,
      folio = case when p ? 'folio' then nullif(trim(p->>'folio'), '') else folio end,
      notas = case when p ? 'notas' then nullif(trim(p->>'notas'), '') else notas end where id = v_id;

    if p ? 'renglones' then
      if jsonb_array_length(p->'renglones') = 0 then raise exception 'Deja al menos un renglón, o cancela la compra.'; end if;
      select array_agg((e->>'id')::uuid) into v_vivos from jsonb_array_elements(p->'renglones') e where e->>'id' is not null;
      for l in select * from compra_lineas where compra_id = v_id and cancelado_en is null and not (id = any (coalesce(v_vivos, '{}'))) loop
        update recepciones set cancelado_en = now(), motivo_cancelacion = 'Renglón quitado al corregir' where compra_linea_id = l.id and cancelado_en is null;
        update compra_lineas set cancelado_en = now(), motivo_cancelacion = 'Renglón quitado al corregir' where id = l.id;
      end loop;
      for x in select * from jsonb_array_elements(p->'renglones') loop
        if nullif(trim(x->>'texto'), '') is null then raise exception 'Escribe qué compraste.'; end if;
        if coalesce((x->>'monto')::numeric, 0) = 0 then raise exception 'Escribe el monto.'; end if;
        if x->>'id' is null then
          select * into r from cantidad_y_precio((x->>'cantidad')::numeric, (x->>'monto')::numeric);
          insert into compra_lineas (empresa_id, compra_id, descripcion, unidad, cantidad, precio_unitario, concepto_id)
          values (c.empresa_id, v_id, trim(x->>'texto'), nullif(trim(x->>'unidad'), ''), r.cantidad, r.precio,
                  coalesce(v_con, (select concepto_id from compra_lineas where compra_id = v_id order by creado_en limit 1)));
        else
          select * into l from compra_lineas where id = (x->>'id')::uuid and compra_id = v_id and cancelado_en is null;
          if l.id is null then raise exception 'Un renglón ya no existe. Vuelve a abrir el gasto.'; end if;
          select l.cantidad as cantidad, l.precio_unitario as precio into r;
          if l.importe <> round((x->>'monto')::numeric, 2) then select * into r from cantidad_y_precio(l.cantidad, (x->>'monto')::numeric); end if;
          update compra_lineas set descripcion = trim(x->>'texto'), cantidad = r.cantidad, precio_unitario = r.precio where id = l.id
             and (descripcion <> trim(x->>'texto') or cantidad <> r.cantidad or precio_unitario <> r.precio);
        end if;
      end loop;
    elsif p ? 'monto' or p ? 'concepto' then
      select count(*) into v_n from compra_lineas where compra_id = v_id and cancelado_en is null;
      if v_n <> 1 then raise exception 'Esta compra tiene varios renglones: corrige cada uno.'; end if;
      select * into l from compra_lineas where compra_id = v_id and cancelado_en is null;
      if p ? 'concepto' and nullif(trim(p->>'concepto'), '') is null then raise exception 'Escribe qué compraste.'; end if;
      if p ? 'monto' and coalesce((p->>'monto')::numeric, 0) = 0 then raise exception 'Escribe el monto.'; end if;
      select l.cantidad as cantidad, l.precio_unitario as precio into r;
      if p ? 'monto' and l.importe <> round((p->>'monto')::numeric, 2) then select * into r from cantidad_y_precio(l.cantidad, (p->>'monto')::numeric); end if;
      update compra_lineas set descripcion = coalesce(nullif(trim(p->>'concepto'), ''), descripcion), cantidad = r.cantidad, precio_unitario = r.precio where id = l.id;
    end if;
    if v_cambia_con then update compra_lineas set concepto_id = v_con, partida_id = null where compra_id = v_id and cancelado_en is null and (concepto_id is distinct from v_con or partida_id is not null); end if;

    -- El pago sigue a la compra: si estaba pagada completa, queda pagada por el nuevo total.
    select comprometido into v_despues from v_compras_resumen where compra_id = v_id;
    v_debe_pagar := case when p ? 'pagado' then case when (p->>'pagado')::boolean then v_despues else 0 end when v_pagado = v_antes and v_antes <> 0 then v_despues else v_pagado end;
    select count(*) into v_n from pagos where compra_id = v_id and cancelado_en is null;
    select * into pg from pagos where compra_id = v_id and cancelado_en is null order by creado_en desc limit 1;
    if v_debe_pagar <> v_pagado or (v_n = 1 and (pg.fecha = c.fecha and v_fecha <> c.fecha or p->>'caja_id' is not null and pg.caja_id is distinct from (p->>'caja_id')::uuid or p->>'metodo' is not null and pg.metodo is distinct from p->>'metodo')) then
      update pagos set cancelado_en = now(), motivo_cancelacion = 'Corregido' where compra_id = v_id and cancelado_en is null;
      if v_debe_pagar <> 0 then
        insert into pagos (empresa_id, proyecto_id, compra_id, monto, metodo, caja_id, fecha, referencia, notas)
        values (c.empresa_id, c.proyecto_id, v_id, v_debe_pagar, coalesce(p->>'metodo', pg.metodo, 'efectivo'), caja_para(c.empresa_id, coalesce((p->>'caja_id')::uuid, pg.caja_id)),
                case when v_n = 0 then (now() at time zone 'America/Mexico_City')::date when pg.fecha = c.fecha then v_fecha else pg.fecha end, pg.referencia, pg.notas);
      end if;
    end if;
    return v_id;
  end if;

  select * into g from pagos_mano_obra where id = v_id for update;
  if g.id is null then raise exception 'No encontré ese registro.'; end if;
  if not puede_escribir(g.empresa_id) then raise exception 'Sin permiso.'; end if;
  if v_nuevo is null then raise exception 'Falta la clave del registro corregido.'; end if;
  if exists (select 1 from pagos_mano_obra where id = v_nuevo) then return v_nuevo; end if;
  if g.cancelado_en is not null then raise exception 'Ese pago ya estaba cancelado.'; end if;
  select * into k from contratos_mano_obra where id = g.contrato_id;
  perform cancelar_gasto(v_id, 'Corregido');
  v_otra := jsonb_build_object('id', v_nuevo, 'proyecto_id', k.proyecto_id, 'tipo', coalesce(p->>'tipo', g.tipo), 'monto', coalesce((p->>'monto')::numeric, g.monto), 'fecha', coalesce((p->>'fecha')::date, g.fecha),
    'caja_id', coalesce((p->>'caja_id')::uuid, g.caja_id), 'notas', case when p ? 'notas' then p->>'notas' else g.notas end);
  if v_cambia_con then v_otra := v_otra || jsonb_build_object('concepto_id', p->>'concepto_id', 'concepto_nuevo', p->>'concepto_nuevo');
  else v_otra := v_otra || jsonb_build_object('concepto_id', g.concepto_id); end if;
  -- Misma persona y misma clase de trato: se queda en su contrato. Si no, se busca o se crea el que toca.
  if not (p ? 'persona' or p ? 'trabajador_id' or p ? 'contrato_id') and ((v_otra->>'tipo' = 'raya') = (k.forma_pago in ('dia', 'semana')) or v_otra->>'tipo' = g.tipo) then
    v_otra := v_otra || jsonb_build_object('contrato_id', g.contrato_id);
  else
    v_otra := v_otra || jsonb_build_object('contrato_id', p->>'contrato_id', 'persona', p->>'persona',
      'trabajador_id', case when p->>'persona' is not null then null else coalesce(p->>'trabajador_id', k.trabajador_id::text) end);
  end if;
  if p ? 'trato' then v_otra := v_otra || jsonb_build_object('trato', p->>'trato'); end if;
  perform registrar_gasto(v_otra);
  -- El comprobante pasa al registro corregido.
  insert into fotos_obra (empresa_id, proyecto_id, tipo, concepto_id, ruta, nota, fecha, pago_id)
    select empresa_id, proyecto_id, tipo, null, ruta, nota, fecha, v_nuevo from fotos_obra where pago_id = v_id and cancelado_en is null;
  update fotos_obra set cancelado_en = now(), motivo_cancelacion = 'Pasó al registro corregido' where pago_id = v_id and cancelado_en is null;
  return v_nuevo;
end $$;

-- Pagar lo que falta de una compra. p_id: clave del pago (reintentar no duplica).
create or replace function pagar_compra(p_id uuid, p_compra uuid, p_caja uuid default null, p_fecha date default null) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_falta numeric; c compras;
begin
  if exists (select 1 from pagos where id = p_id) then return p_id; end if;
  select * into c from compras where id = p_compra for update;
  if c.id is null then raise exception 'No encontré la compra.'; end if;
  if not puede_escribir(c.empresa_id) then raise exception 'Sin permiso.'; end if;
  select por_pagar into v_falta from v_compras_resumen where compra_id = p_compra;
  if coalesce(v_falta, 0) <= 0 then raise exception 'Esta compra ya está pagada.'; end if;
  insert into pagos (id, empresa_id, proyecto_id, compra_id, monto, metodo, caja_id, fecha)
  values (p_id, c.empresa_id, c.proyecto_id, p_compra, v_falta, 'efectivo', caja_para(c.empresa_id, p_caja), coalesce(p_fecha, (now() at time zone 'America/Mexico_City')::date));
  return p_id;
end $$;

-- ───────── Presupuesto completo (Excel o edición en pantalla) ─────────
-- Guarda una versión nueva y la deja como base; la anterior queda como «reemplazado», no se pierde.
-- p: id, proyecto_id, nombre, capitulos [{nombre, concepto_id, partidas [{clave, texto, unidad, cantidad, pu, concepto_id, origen}]}]
create or replace function guardar_presupuesto(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid := (p->>'id')::uuid; v_proy uuid := (p->>'proyecto_id')::uuid; v_emp uuid; v_cap record; v_ren record; v_con uuid; v_pa uuid; v_n int := 0; v_nom text; v_ori uuid;
begin
  if v_id is null then raise exception 'Falta la clave del presupuesto.'; end if;
  if exists (select 1 from presupuestos where id = v_id and estado <> 'borrador') then return v_id; end if;
  perform pg_advisory_xact_lock(hashtext(v_proy::text)); -- dos guardados a la vez no chocan en el número de versión
  select empresa_id into v_emp from proyectos where id = v_proy;
  if v_emp is null then raise exception 'No encontré la obra.'; end if;
  if not puede_escribir(v_emp) then raise exception 'Sin permiso.'; end if;
  insert into presupuestos (id, empresa_id, proyecto_id, version, nombre)
  values (v_id, v_emp, v_proy, (select coalesce(max(version), 0) + 1 from presupuestos where proyecto_id = v_proy), coalesce(nullif(trim(p->>'nombre'), ''), 'Presupuesto'));
  for v_cap in select e.value as j from jsonb_array_elements(coalesce(p->'capitulos', '[]'::jsonb)) with ordinality e order by e.ordinality loop
    v_nom := nullif(trim(regexp_replace(coalesce(v_cap.j->>'nombre', ''), '\s+', ' ', 'g')), '');
    v_con := null;
    if v_cap.j->>'concepto_id' is not null then v_con := concepto_para(v_proy, (v_cap.j->>'concepto_id')::uuid, null); end if;
    -- El mismo capítulo conserva la partida a la que ya se cargaron sus gastos.
    if v_con is null and v_nom is not null then
      select pa.concepto_id into v_con from partidas pa join presupuestos pr on pr.id = pa.presupuesto_id
       where pr.proyecto_id = v_proy and pr.estado = 'base' and lower(trim(pa.capitulo)) = lower(v_nom) and pa.concepto_id is not null
       group by pa.concepto_id order by sum(pa.importe) desc limit 1;
      v_con := coalesce(v_con, concepto_para(v_proy, null, v_nom));
    end if;
    for v_ren in select e.value as j from jsonb_array_elements(coalesce(v_cap.j->'partidas', '[]'::jsonb)) with ordinality e order by e.ordinality loop
      insert into partidas (empresa_id, presupuesto_id, capitulo, clave, descripcion, unidad, cantidad, precio_unitario, orden, concepto_id)
      values (v_emp, v_id, v_nom, nullif(trim(v_ren.j->>'clave'), ''), trim(v_ren.j->>'texto'), nullif(trim(v_ren.j->>'unidad'), ''), coalesce((v_ren.j->>'cantidad')::numeric, 0), coalesce((v_ren.j->>'pu')::numeric, 0),
              v_n, coalesce(concepto_para(v_proy, (v_ren.j->>'concepto_id')::uuid, null), v_con)) returning id into v_pa;
      v_n := v_n + 1;
      -- Medidas y análisis de precio que ya tenía ese renglón.
      v_ori := (v_ren.j->>'origen')::uuid;
      if v_ori is not null and exists (select 1 from partidas pa join presupuestos pr on pr.id = pa.presupuesto_id where pa.id = v_ori and pr.proyecto_id = v_proy) then
        insert into generadores (empresa_id, partida_id, descripcion, piezas, largo, ancho, alto, orden) select empresa_id, v_pa, descripcion, piezas, largo, ancho, alto, orden from generadores where partida_id = v_ori;
        insert into insumos_apu (empresa_id, partida_id, tipo, descripcion, unidad, cantidad, precio, orden) select empresa_id, v_pa, tipo, descripcion, unidad, cantidad, precio, orden from insumos_apu where partida_id = v_ori;
      end if;
    end loop;
  end loop;
  if v_n = 0 then raise exception 'El presupuesto no tiene conceptos.'; end if;
  perform aprobar_presupuesto(v_id);
  return v_id;
end $$;

revoke execute on function concepto_para(uuid, uuid, text), caja_para(uuid, uuid), proveedor_para(uuid, text), cantidad_y_precio(numeric, numeric), registrar_gasto(jsonb), cancelar_gasto(uuid, text), corregir_gasto(jsonb), pagar_compra(uuid, uuid, uuid, date), guardar_presupuesto(jsonb) from anon, public;
grant execute on function concepto_para(uuid, uuid, text), caja_para(uuid, uuid), proveedor_para(uuid, text), cantidad_y_precio(numeric, numeric), registrar_gasto(jsonb), cancelar_gasto(uuid, text), corregir_gasto(jsonb), pagar_compra(uuid, uuid, uuid, date), guardar_presupuesto(jsonb) to authenticated;
