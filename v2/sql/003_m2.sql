-- Control de Obra v2 · 003 · m² de construcción, conceptos por etapa y costo por concepto/etapa/m².
-- Solo agrega; se puede correr dos veces sin dañar datos.
begin;

alter table proyectos add column if not exists m2_construccion numeric(12, 2) check (m2_construccion is null or m2_construccion > 0);

-- Conceptos de la obra agrupados por etapa (Concreto, Castillos, Dalas, Muros, Enjarre, Pintura…).
create table if not exists conceptos_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  etapa text not null check (etapa in ('obra_negra', 'obra_gris', 'obra_blanca', 'terminado', 'otros')),
  nombre text not null check (trim(nombre) <> ''),
  unidad text,
  orden int not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  unique (proyecto_id, nombre),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);

alter table compra_lineas add column if not exists concepto_id uuid;
alter table partidas add column if not exists concepto_id uuid;
alter table movimientos_inventario add column if not exists concepto_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'compra_lineas_concepto_fk') then
    alter table compra_lineas add constraint compra_lineas_concepto_fk foreign key (concepto_id, empresa_id) references conceptos_obra (id, empresa_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'partidas_concepto_fk') then
    alter table partidas add constraint partidas_concepto_fk foreign key (concepto_id, empresa_id) references conceptos_obra (id, empresa_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'movimientos_concepto_fk') then
    alter table movimientos_inventario add constraint movimientos_concepto_fk foreign key (concepto_id, empresa_id) references conceptos_obra (id, empresa_id) on delete restrict;
  end if;
end $$;

-- El concepto debe ser del mismo proyecto que la compra.
create or replace function validar_concepto_linea() returns trigger language plpgsql set search_path = public as $$
begin
  if new.concepto_id is not null and not exists (
       select 1 from conceptos_obra co join compras c on c.proyecto_id = co.proyecto_id
        where co.id = new.concepto_id and c.id = new.compra_id) then
    raise exception 'El concepto no es de este proyecto.';
  end if;
  return new;
end $$;
drop trigger if exists t_validar_concepto_linea on compra_lineas;
create trigger t_validar_concepto_linea before insert or update on compra_lineas for each row execute function validar_concepto_linea();

-- Conceptos de inicio (se pueden cambiar, agregar o archivar).
create or replace function sembrar_conceptos(p_proyecto uuid) returns int
language plpgsql set search_path = public as $$
declare v_emp uuid; v_n int;
begin
  select empresa_id into v_emp from proyectos where id = p_proyecto;
  if v_emp is null then raise exception 'Proyecto no encontrado.'; end if;
  if exists (select 1 from conceptos_obra where proyecto_id = p_proyecto) then return 0; end if;
  insert into conceptos_obra (empresa_id, proyecto_id, etapa, nombre, orden)
  select v_emp, p_proyecto, e, n, o from (values
    ('obra_negra', 'Preliminares y trazo', 1), ('obra_negra', 'Excavación y cimentación', 2), ('obra_negra', 'Concreto', 3),
    ('obra_negra', 'Acero de refuerzo', 4), ('obra_negra', 'Castillos', 5), ('obra_negra', 'Dalas', 6), ('obra_negra', 'Muros', 7), ('obra_negra', 'Losas', 8),
    ('obra_gris', 'Enjarres', 10), ('obra_gris', 'Firmes', 11), ('obra_gris', 'Instalación hidráulica', 12), ('obra_gris', 'Instalación sanitaria', 13), ('obra_gris', 'Instalación eléctrica', 14),
    ('obra_blanca', 'Yeso y pasta', 20), ('obra_blanca', 'Pintura', 21), ('obra_blanca', 'Pisos y azulejos', 22),
    ('terminado', 'Carpintería', 30), ('terminado', 'Herrería y cancelería', 31), ('terminado', 'Muebles de baño', 32), ('terminado', 'Limpieza final', 33),
    ('otros', 'Terreno', 40), ('otros', 'Trámites y licencias', 41), ('otros', 'Indirectos', 42)) as t(e, n, o);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Costo por concepto: lo comprado o contratado para ese concepto (con IVA), contra su presupuesto base, y por m².
create or replace view v_costo_concepto with (security_invoker = true) as
with comp as (
  select c.proyecto_id, cl.concepto_id, sum(round(cl.importe * case when c.precios_incluyen_iva then 1 else 1 + c.tasa_iva end, 2)) as costo
    from compra_lineas cl join compras c on c.id = cl.compra_id
   where cl.cancelado_en is null and c.estado <> 'cancelada' group by 1, 2),
pres as (
  select pr.proyecto_id, pa.concepto_id, sum(pa.importe) as presupuesto
    from partidas pa join presupuestos pr on pr.id = pa.presupuesto_id where pr.estado = 'base' group by 1, 2),
llaves as (
  select proyecto_id, id as concepto_id from conceptos_obra where archivado_en is null
  union select proyecto_id, concepto_id from comp
  union select proyecto_id, concepto_id from pres)
select p.id as proyecto_id, p.empresa_id, k.concepto_id,
       coalesce(co.nombre, 'Sin concepto') as concepto, coalesce(co.etapa, 'sin_etapa') as etapa, coalesce(co.orden, 99) as orden,
       coalesce(pr.presupuesto, 0) as presupuesto, coalesce(cm.costo, 0) as costo,
       case when p.m2_construccion > 0 then round(coalesce(cm.costo, 0) / p.m2_construccion, 2) end as costo_m2,
       case when p.m2_construccion > 0 then round(coalesce(pr.presupuesto, 0) / p.m2_construccion, 2) end as presupuesto_m2
  from llaves k
  join proyectos p on p.id = k.proyecto_id
  left join conceptos_obra co on co.id = k.concepto_id
  left join comp cm on cm.proyecto_id = k.proyecto_id and cm.concepto_id is not distinct from k.concepto_id
  left join pres pr on pr.proyecto_id = k.proyecto_id and pr.concepto_id is not distinct from k.concepto_id;

-- Por etapa: obra negra, gris, blanca, terminado, otros y sin concepto; con su costo por m².
create or replace view v_costo_etapa with (security_invoker = true) as
select v.proyecto_id, v.empresa_id, v.etapa, sum(v.presupuesto) as presupuesto, sum(v.costo) as costo,
       case when max(p.m2_construccion) > 0 then round(sum(v.costo) / max(p.m2_construccion), 2) end as costo_m2,
       case when max(p.m2_construccion) > 0 then round(sum(v.presupuesto) / max(p.m2_construccion), 2) end as presupuesto_m2
  from v_costo_concepto v join proyectos p on p.id = v.proyecto_id
 group by v.proyecto_id, v.empresa_id, v.etapa;

-- Historial, sin borrar y seguridad por empresa.
drop trigger if exists t_historial on conceptos_obra;
create trigger t_historial after insert or update or delete on conceptos_obra for each row execute function registrar_historial();
drop trigger if exists t_sin_borrar on conceptos_obra;
create trigger t_sin_borrar before delete on conceptos_obra for each row execute function impedir_borrado();
alter table conceptos_obra enable row level security;
revoke all on conceptos_obra from anon;
grant select, insert, update on conceptos_obra to authenticated;
drop policy if exists p_ver on conceptos_obra;
drop policy if exists p_crear on conceptos_obra;
drop policy if exists p_cambiar on conceptos_obra;
create policy p_ver on conceptos_obra for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on conceptos_obra for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on conceptos_obra for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));
grant select on v_costo_concepto, v_costo_etapa to authenticated;
revoke all on v_costo_concepto, v_costo_etapa from anon;
grant execute on function sembrar_conceptos(uuid) to authenticated;
revoke execute on function sembrar_conceptos(uuid) from anon, public;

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
