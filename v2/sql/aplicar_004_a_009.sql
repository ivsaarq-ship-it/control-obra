-- Cambios 004 a 009 en un solo archivo. Pegar completo en Supabase → SQL Editor → Run. Se puede correr más de una vez.

-- ═════ sql/004_personas.sql ═════
-- 004: Personas (mano de obra). Contrato por trabajador y proyecto; pagos (anticipo, abono, finiquito) que salen de una caja.
-- Repetible: se puede correr varias veces sin romper nada.

create table if not exists contratos_mano_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  trabajador_id uuid not null,
  forma_pago text not null default 'destajo' check (forma_pago in ('destajo', 'dia', 'semana')),
  monto_contratado numeric(18, 2) not null default 0 check (monto_contratado >= 0),
  avance_real numeric(5, 2) not null default 0 check (avance_real between 0 and 100), -- lo captura el usuario a mano
  finiquitado boolean not null default false,
  notas text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  foreign key (trabajador_id, empresa_id) references trabajadores (id, empresa_id) on delete restrict,
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);

create table if not exists pagos_mano_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  contrato_id uuid not null,
  caja_id uuid not null,
  tipo text not null default 'abono' check (tipo in ('anticipo', 'abono', 'finiquito')),
  monto numeric(18, 2) not null check (monto > 0),
  fecha date not null default current_date,
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (contrato_id, empresa_id) references contratos_mano_obra (id, empresa_id) on delete restrict,
  foreign key (caja_id, empresa_id) references cajas (id, empresa_id) on delete restrict
);
create index if not exists i_pagos_mano_obra_contrato on pagos_mano_obra (contrato_id);
create index if not exists i_contratos_mano_obra_proyecto on contratos_mano_obra (proyecto_id);

-- Saldo por persona: lo dado, lo que falta, % por pagos (automático) vs % real (a mano) y préstamos vivos.
create or replace view v_contratos_saldo with (security_invoker = true) as
select k.id as contrato_id, k.empresa_id, k.proyecto_id, k.trabajador_id, t.nombre as trabajador, t.oficio, k.forma_pago,
       k.monto_contratado, coalesce(p.pagado, 0) as pagado, k.monto_contratado - coalesce(p.pagado, 0) as falta,
       case when k.monto_contratado > 0 then round(100 * coalesce(p.pagado, 0) / k.monto_contratado, 1) end as avance_pagado,
       k.avance_real, k.finiquitado, coalesce(pr.prestado, 0) as prestado
  from contratos_mano_obra k
  join trabajadores t on t.id = k.trabajador_id
  left join lateral (select sum(monto) as pagado from pagos_mano_obra where contrato_id = k.id and cancelado_en is null) p on true
  left join lateral (select sum(saldo) as prestado from v_prestamos_saldo
                      where trabajador_id = k.trabajador_id and (proyecto_id = k.proyecto_id or proyecto_id is null)) pr on true
 where k.archivado_en is null;

-- Las cajas también bajan con los pagos de mano de obra.
create or replace view v_cajas_saldo with (security_invoker = true) as
select c.id as caja_id, c.empresa_id, c.proyecto_id, c.nombre, c.tipo, c.responsable,
       coalesce(m.entradas, 0) + coalesce(ab.entradas, 0) as entradas,
       coalesce(m.salidas, 0) + coalesce(pg.salidas, 0) + coalesce(pr.salidas, 0) + coalesce(pm.salidas, 0) as salidas,
       coalesce(pg.salidas, 0) as pagado_desde_caja,
       coalesce(m.entradas, 0) + coalesce(ab.entradas, 0) - coalesce(m.salidas, 0) - coalesce(pg.salidas, 0) - coalesce(pr.salidas, 0) - coalesce(pm.salidas, 0) as saldo
  from cajas c
  left join lateral (select sum(monto) filter (where tipo in ('aportacion', 'transferencia_entrada', 'ajuste_entrada')) as entradas,
                            sum(monto) filter (where tipo in ('retiro', 'transferencia_salida', 'ajuste_salida')) as salidas
                       from movimientos_caja where caja_id = c.id and cancelado_en is null) m on true
  left join lateral (select sum(monto) as salidas from pagos where caja_id = c.id and cancelado_en is null) pg on true
  left join lateral (select sum(monto) as salidas from prestamos where caja_id = c.id and cancelado_en is null) pr on true
  left join lateral (select sum(monto) as entradas from abonos_prestamo where caja_id = c.id and forma = 'efectivo' and cancelado_en is null) ab on true
  left join lateral (select sum(monto) as salidas from pagos_mano_obra where caja_id = c.id and cancelado_en is null) pm on true
 where c.archivado_en is null;

-- Un pago no puede ir a un contrato archivado.
create or replace function validar_pago_mano_obra() returns trigger language plpgsql set search_path = public as $$
begin
  if exists (select 1 from contratos_mano_obra where id = new.contrato_id and archivado_en is not null) then
    raise exception 'Ese contrato está archivado';
  end if;
  return new;
end $$;
drop trigger if exists t_validar_pago_mano_obra on pagos_mano_obra;
create trigger t_validar_pago_mano_obra before insert on pagos_mano_obra for each row execute function validar_pago_mano_obra();

do $$
declare t text;
begin
  foreach t in array array['contratos_mano_obra', 'pagos_mano_obra'] loop
    execute format('drop trigger if exists t_historial on %I', t);
    execute format('create trigger t_historial after insert or update or delete on %I for each row execute function registrar_historial()', t);
    execute format('drop trigger if exists t_sin_borrar on %I', t);
    execute format('create trigger t_sin_borrar before delete on %I for each row execute function impedir_borrado()', t);
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('drop policy if exists p_ver on %I', t);
    execute format('drop policy if exists p_crear on %I', t);
    execute format('drop policy if exists p_cambiar on %I', t);
    execute format('create policy p_ver on %I for select to authenticated using (es_miembro(empresa_id))', t);
    execute format('create policy p_crear on %I for insert to authenticated with check (puede_escribir(empresa_id))', t);
    execute format('create policy p_cambiar on %I for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id))', t);
  end loop;
end $$;
drop trigger if exists t_solo_cancelar on pagos_mano_obra;
create trigger t_solo_cancelar before update on pagos_mano_obra for each row execute function solo_cancelar();

grant select on v_contratos_saldo, v_cajas_saldo to authenticated;
revoke all on v_contratos_saldo, v_cajas_saldo from anon;

-- ═════ sql/005_avance.sql ═════
-- 005: Calendario de obra. Fechas planeadas por concepto y registro diario de avance (% acumulado).
-- Repetible: se puede correr varias veces sin romper nada.

alter table conceptos_obra add column if not exists inicio_plan date;
alter table conceptos_obra add column if not exists fin_plan date;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'conceptos_obra_plan_ck') then
    alter table conceptos_obra add constraint conceptos_obra_plan_ck check (fin_plan is null or inicio_plan is null or fin_plan >= inicio_plan);
  end if;
end $$;

create table if not exists avances_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  concepto_id uuid not null,
  fecha date not null default current_date,
  avance numeric(5, 2) not null check (avance between 0 and 100), -- % acumulado del concepto a esa fecha
  hecho text,                                                      -- qué se hizo: "2 m³", "1 muro"
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (concepto_id, empresa_id) references conceptos_obra (id, empresa_id) on delete restrict,
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);
create index if not exists i_avances_obra_concepto on avances_obra (concepto_id, fecha);

create or replace function validar_avance() returns trigger language plpgsql set search_path = public as $$
begin
  if not exists (select 1 from conceptos_obra where id = new.concepto_id and proyecto_id = new.proyecto_id) then
    raise exception 'Ese concepto no es de este proyecto';
  end if;
  return new;
end $$;
drop trigger if exists t_validar_avance on avances_obra;
create trigger t_validar_avance before insert on avances_obra for each row execute function validar_avance();

-- Por concepto: plan (fechas y % que debería llevar hoy) contra real (último avance capturado).
create or replace view v_avance_concepto with (security_invoker = true) as
select co.id as concepto_id, co.empresa_id, co.proyecto_id, co.nombre, co.etapa, co.orden, co.inicio_plan, co.fin_plan,
       coalesce(u.avance, 0) as avance_real, r.inicio_real, r.fin_real, u.fecha as ultimo_registro,
       case when co.inicio_plan is null or co.fin_plan is null then null
            when current_date < co.inicio_plan then 0
            when current_date >= co.fin_plan then 100
            else round(100.0 * (current_date - co.inicio_plan + 1) / (co.fin_plan - co.inicio_plan + 1), 1) end as avance_plan
  from conceptos_obra co
  left join lateral (select avance, fecha from avances_obra where concepto_id = co.id and cancelado_en is null
                      order by fecha desc, creado_en desc limit 1) u on true
  left join lateral (select min(fecha) as inicio_real, min(fecha) filter (where avance >= 100) as fin_real
                       from avances_obra where concepto_id = co.id and cancelado_en is null) r on true
 where co.archivado_en is null;

-- Por proyecto: promedio de los conceptos que están en el programa (con fechas o con avance).
create or replace view v_avance_proyecto with (security_invoker = true) as
select proyecto_id, empresa_id,
       round(avg(avance_real), 1) as avance_real,
       round(avg(avance_plan) filter (where avance_plan is not null), 1) as avance_plan,
       count(*) as conceptos
  from v_avance_concepto
 where inicio_plan is not null or avance_real > 0
 group by proyecto_id, empresa_id;

drop trigger if exists t_historial on avances_obra;
create trigger t_historial after insert or update or delete on avances_obra for each row execute function registrar_historial();
drop trigger if exists t_sin_borrar on avances_obra;
create trigger t_sin_borrar before delete on avances_obra for each row execute function impedir_borrado();
drop trigger if exists t_solo_cancelar on avances_obra;
create trigger t_solo_cancelar before update on avances_obra for each row execute function solo_cancelar();
alter table avances_obra enable row level security;
revoke all on avances_obra from anon;
grant select, insert, update on avances_obra to authenticated;
drop policy if exists p_ver on avances_obra;
drop policy if exists p_crear on avances_obra;
drop policy if exists p_cambiar on avances_obra;
create policy p_ver on avances_obra for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on avances_obra for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on avances_obra for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));

grant select on v_avance_concepto, v_avance_proyecto to authenticated;
revoke all on v_avance_concepto, v_avance_proyecto from anon;

-- ═════ sql/006_generadores_apu.sql ═════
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
       a.pu_apu, a.materiales, a.mano_obra, a.equipo, a.renglones as renglones_apu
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

-- ═════ sql/007_fotos.sql ═════
-- 007: Fotos de obra (avance, ticket, incidencia). El archivo va en Storage (carpeta = empresa); aquí queda el registro.
-- Repetible: se puede correr varias veces sin romper nada.

create table if not exists fotos_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  tipo text not null default 'avance' check (tipo in ('avance', 'ticket', 'incidencia')),
  concepto_id uuid,
  compra_id uuid,                               -- foto del ticket de esa compra
  ruta text not null check (trim(ruta) <> ''),  -- ruta dentro del bucket "fotos": <empresa>/<proyecto>/<id>.jpg
  nota text,
  fecha date not null default current_date,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (concepto_id, empresa_id) references conceptos_obra (id, empresa_id) on delete restrict,
  foreign key (compra_id, empresa_id) references compras (id, empresa_id) on delete restrict
);
alter table fotos_obra add column if not exists compra_id uuid;
create index if not exists i_fotos_obra_proyecto on fotos_obra (proyecto_id, fecha);

-- La ruta debe empezar con la empresa dueña (así Storage solo deja verla a sus miembros).
create or replace function validar_foto() returns trigger language plpgsql set search_path = public as $$
begin
  if split_part(new.ruta, '/', 1) <> new.empresa_id::text then raise exception 'La foto no está en la carpeta de la empresa'; end if;
  if new.concepto_id is not null and not exists (select 1 from conceptos_obra where id = new.concepto_id and proyecto_id = new.proyecto_id) then
    raise exception 'Ese concepto no es de este proyecto';
  end if;
  return new;
end $$;
drop trigger if exists t_validar_foto on fotos_obra;
create trigger t_validar_foto before insert on fotos_obra for each row execute function validar_foto();

drop trigger if exists t_historial on fotos_obra;
create trigger t_historial after insert or update or delete on fotos_obra for each row execute function registrar_historial();
drop trigger if exists t_sin_borrar on fotos_obra;
create trigger t_sin_borrar before delete on fotos_obra for each row execute function impedir_borrado();
drop trigger if exists t_solo_cancelar on fotos_obra;
create trigger t_solo_cancelar before update on fotos_obra for each row execute function solo_cancelar();
alter table fotos_obra enable row level security;
revoke all on fotos_obra from anon;
grant select, insert, update on fotos_obra to authenticated;
drop policy if exists p_ver on fotos_obra;
drop policy if exists p_crear on fotos_obra;
drop policy if exists p_cambiar on fotos_obra;
create policy p_ver on fotos_obra for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on fotos_obra for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on fotos_obra for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));

-- Bucket privado "fotos" en Supabase Storage (en el Postgres de pruebas no existe y se salta).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('fotos', 'fotos', false) on conflict (id) do nothing;
    execute 'drop policy if exists fotos_ver on storage.objects';
    execute 'drop policy if exists fotos_subir on storage.objects';
    execute $p$create policy fotos_ver on storage.objects for select to authenticated
             using (bucket_id = 'fotos' and es_miembro(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy fotos_subir on storage.objects for insert to authenticated
             with check (bucket_id = 'fotos' and puede_escribir(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;

-- ═════ sql/008_tareas.sql ═════
-- 008: Tareas e incidencias (pendientes de obra con responsable, prioridad y estado). Repetible.

create table if not exists tareas_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  tipo text not null default 'tarea' check (tipo in ('tarea', 'incidencia')),
  titulo text not null check (trim(titulo) <> ''),
  responsable text,
  prioridad text not null default 'media' check (prioridad in ('alta', 'media', 'baja')),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'en_curso', 'hecha')),
  fecha_limite date,
  concepto_id uuid,
  notas text,
  terminada_en timestamptz,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (concepto_id, empresa_id) references conceptos_obra (id, empresa_id) on delete restrict
);
create index if not exists i_tareas_obra_proyecto on tareas_obra (proyecto_id, estado);

-- Al marcar "hecha" se guarda cuándo; si se reabre, se limpia.
create or replace function tareas_estado() returns trigger language plpgsql as $$
begin
  if new.estado = 'hecha' and (tg_op = 'INSERT' or old.estado <> 'hecha') then new.terminada_en := now(); end if;
  if new.estado <> 'hecha' then new.terminada_en := null; end if;
  return new;
end $$;
drop trigger if exists t_tareas_estado on tareas_obra;
create trigger t_tareas_estado before insert or update on tareas_obra for each row execute function tareas_estado();

drop trigger if exists t_historial on tareas_obra;
create trigger t_historial after insert or update or delete on tareas_obra for each row execute function registrar_historial();
drop trigger if exists t_sin_borrar on tareas_obra;
create trigger t_sin_borrar before delete on tareas_obra for each row execute function impedir_borrado();
alter table tareas_obra enable row level security;
revoke all on tareas_obra from anon;
grant select, insert, update on tareas_obra to authenticated;
drop policy if exists p_ver on tareas_obra;
drop policy if exists p_crear on tareas_obra;
drop policy if exists p_cambiar on tareas_obra;
create policy p_ver on tareas_obra for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on tareas_obra for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on tareas_obra for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));

-- ═════ sql/009_planos.sql ═════
-- 009: Planos y documentos del proyecto con control de versiones (PDF, DWG, Excel, imágenes). Repetible.
-- El archivo va en Storage, bucket privado "archivos" (carpeta = empresa). Cada nombre lleva su historial de versiones.

create table if not exists planos_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  nombre text not null check (trim(nombre) <> ''),
  disciplina text not null default 'arquitectonico'
    check (disciplina in ('arquitectonico', 'estructural', 'instalaciones', 'presupuesto', 'contrato', 'otro')),
  version int not null default 1,
  ruta text not null check (trim(ruta) <> ''),
  archivo_nombre text,
  notas text,                                    -- qué cambió en esta versión
  fecha date not null default current_date,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (proyecto_id, nombre, version),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);

-- La versión la pone la base (siguiente número para ese nombre) y la ruta debe ir en la carpeta de la empresa.
create or replace function planos_version() returns trigger language plpgsql set search_path = public as $$
begin
  if split_part(new.ruta, '/', 1) <> new.empresa_id::text then raise exception 'El archivo no está en la carpeta de la empresa'; end if;
  perform pg_advisory_xact_lock(hashtext(new.proyecto_id::text || lower(trim(new.nombre))));
  new.nombre := trim(new.nombre);
  select coalesce(max(version), 0) + 1 into new.version from planos_obra where proyecto_id = new.proyecto_id and lower(nombre) = lower(new.nombre);
  return new;
end $$;
drop trigger if exists t_planos_version on planos_obra;
create trigger t_planos_version before insert on planos_obra for each row execute function planos_version();

-- Solo la última versión vigente de cada plano (las canceladas no cuentan).
create or replace view v_planos_vigentes with (security_invoker = true) as
select distinct on (proyecto_id, lower(nombre)) id, empresa_id, proyecto_id, nombre, disciplina, version, ruta, archivo_nombre, notas, fecha,
       (select count(*) from planos_obra x where x.proyecto_id = p.proyecto_id and lower(x.nombre) = lower(p.nombre) and x.cancelado_en is null) as versiones
  from planos_obra p
 where cancelado_en is null
 order by proyecto_id, lower(nombre), version desc;

drop trigger if exists t_historial on planos_obra;
create trigger t_historial after insert or update or delete on planos_obra for each row execute function registrar_historial();
drop trigger if exists t_sin_borrar on planos_obra;
create trigger t_sin_borrar before delete on planos_obra for each row execute function impedir_borrado();
drop trigger if exists t_solo_cancelar on planos_obra;
create trigger t_solo_cancelar before update on planos_obra for each row execute function solo_cancelar();
alter table planos_obra enable row level security;
revoke all on planos_obra from anon;
grant select, insert, update on planos_obra to authenticated;
drop policy if exists p_ver on planos_obra;
drop policy if exists p_crear on planos_obra;
drop policy if exists p_cambiar on planos_obra;
create policy p_ver on planos_obra for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on planos_obra for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on planos_obra for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));
grant select on v_planos_vigentes to authenticated;
revoke all on v_planos_vigentes from anon;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public) values ('archivos', 'archivos', false) on conflict (id) do nothing;
    execute 'drop policy if exists archivos_ver on storage.objects';
    execute 'drop policy if exists archivos_subir on storage.objects';
    execute $p$create policy archivos_ver on storage.objects for select to authenticated
             using (bucket_id = 'archivos' and es_miembro(((storage.foldername(name))[1])::uuid))$p$;
    execute $p$create policy archivos_subir on storage.objects for insert to authenticated
             with check (bucket_id = 'archivos' and puede_escribir(((storage.foldername(name))[1])::uuid))$p$;
  end if;
end $$;
