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
