-- 013: Personal: sueldo por día, asistencia diaria (completo, medio día, falta) y pago de raya. Repetible.
alter table trabajadores add column if not exists sueldo_diario numeric(12, 2) check (sueldo_diario >= 0);

create table if not exists asistencias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  trabajador_id uuid not null,
  fecha date not null,
  valor numeric(3, 2) not null check (valor in (0, 0.5, 1)),  -- 1 = día completo, 0.5 = medio día, 0 = faltó
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (trabajador_id, fecha),
  foreign key (trabajador_id, empresa_id) references trabajadores (id, empresa_id) on delete restrict,
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);
create index if not exists i_asistencias_proyecto on asistencias (proyecto_id, fecha);

-- La raya es un pago más a la persona.
alter table pagos_mano_obra drop constraint if exists pagos_mano_obra_tipo_check;
alter table pagos_mano_obra add constraint pagos_mano_obra_tipo_check check (tipo in ('anticipo', 'abono', 'finiquito', 'raya'));

drop trigger if exists t_historial on asistencias;
create trigger t_historial after insert or update or delete on asistencias for each row execute function registrar_historial();
alter table asistencias enable row level security;
revoke all on asistencias from anon;
grant select, insert, update, delete on asistencias to authenticated;
drop policy if exists p_ver on asistencias;
drop policy if exists p_crear on asistencias;
drop policy if exists p_cambiar on asistencias;
drop policy if exists p_quitar on asistencias;
create policy p_ver on asistencias for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on asistencias for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on asistencias for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));
create policy p_quitar on asistencias for delete to authenticated using (puede_escribir(empresa_id));
