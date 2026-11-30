-- 006: Generadores (medidas → cantidad de cada partida) y precios unitarios (insumos → precio de cada partida).
-- Solo se editan mientras el presupuesto está en borrador. Repetible.

create table if not exists generadores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  partida_id uuid not null,
  descripcion text,                       -- eje, tramo o ubicación: "Eje A, 1-3"
  piezas numeric(12, 4) not null default 1 check (piezas >= 0),
  largo numeric(12, 4) check (largo >= 0),
  ancho numeric(12, 4) check (ancho >= 0),
  alto numeric(12, 4) check (alto >= 0),
  cantidad numeric(18, 4) generated always as (round(piezas * coalesce(largo, 1) * coalesce(ancho, 1) * coalesce(alto, 1), 4)) stored,
  orden int not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (partida_id, empresa_id) references partidas (id, empresa_id) on delete cascade
);
create index if not exists i_generadores_partida on generadores (partida_id);

create table if not exists insumos_apu (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  partida_id uuid not null,
  tipo text not null default 'material' check (tipo in ('material', 'mano_obra', 'equipo')),
  descripcion text not null check (trim(descripcion) <> ''),
  unidad text,
  cantidad numeric(16, 4) not null default 0 check (cantidad >= 0), -- por cada unidad de la partida
  precio numeric(16, 2) not null default 0 check (precio >= 0),
  importe numeric(18, 4) generated always as (round(cantidad * precio, 4)) stored,
  orden int not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (partida_id, empresa_id) references partidas (id, empresa_id) on delete cascade
);
create index if not exists i_insumos_apu_partida on insumos_apu (partida_id);

-- Generadores e insumos siguen la regla de la partida: solo en borrador.
create or replace function hijos_partida_solo_en_borrador() returns trigger language plpgsql set search_path = public as $$
declare v_estado text;
begin
  select pr.estado into v_estado from partidas pa join presupuestos pr on pr.id = pa.presupuesto_id
   where pa.id = coalesce(case when tg_op <> 'DELETE' then new.partida_id end, old.partida_id);
  if v_estado is distinct from 'borrador' then
    raise exception 'El presupuesto está congelado: crea una nueva versión para cambiarlo.';
  end if;
  return coalesce(new, old);
end $$;

-- Detalle de cada partida: lo que dan sus generadores y su análisis de precio unitario.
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

do $$
declare t text;
begin
  foreach t in array array['generadores', 'insumos_apu'] loop
    execute format('drop trigger if exists t_historial on %I', t);
    execute format('create trigger t_historial after insert or update or delete on %I for each row execute function registrar_historial()', t);
    execute format('drop trigger if exists t_borrador on %I', t);
    execute format('create trigger t_borrador before insert or update or delete on %I for each row execute function hijos_partida_solo_en_borrador()', t);
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop policy if exists p_ver on %I', t);
    execute format('drop policy if exists p_crear on %I', t);
    execute format('drop policy if exists p_cambiar on %I', t);
    execute format('drop policy if exists p_quitar on %I', t);
    execute format('create policy p_ver on %I for select to authenticated using (es_miembro(empresa_id))', t);
    execute format('create policy p_crear on %I for insert to authenticated with check (puede_escribir(empresa_id))', t);
    execute format('create policy p_cambiar on %I for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id))', t);
    execute format('create policy p_quitar on %I for delete to authenticated using (puede_escribir(empresa_id))', t);
  end loop;
end $$;

grant select on v_partidas_detalle to authenticated;
revoke all on v_partidas_detalle from anon;
