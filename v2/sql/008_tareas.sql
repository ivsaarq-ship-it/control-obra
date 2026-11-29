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
