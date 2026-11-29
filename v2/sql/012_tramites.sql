-- 012: Permisos y trámites de gobierno de la obra (licencia, CFE, agua, sindicato, IMSS...). Repetible.
create table if not exists tramites_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  tipo text not null check (tipo in ('licencia', 'alineamiento', 'uso_suelo', 'cfe', 'agua', 'drenaje', 'sindicato', 'imss',
                                     'proteccion_civil', 'dro', 'demolicion', 'terminacion', 'otro')),
  nombre text,                               -- para "otro"
  estado text not null default 'pendiente' check (estado in ('pendiente', 'en_tramite', 'aprobado', 'vencido', 'no_aplica')),
  dependencia text,
  folio text,
  fecha_tramite date,
  fecha_vencimiento date,
  costo numeric(18, 2) check (costo >= 0),
  gestor text,
  notas text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);
create unique index if not exists u_tramites_tipo on tramites_obra (proyecto_id, tipo) where tipo <> 'otro' and archivado_en is null;

-- Sus fotos y archivos van como documentos (planos_obra) ligados al trámite.
alter table planos_obra add column if not exists tramite_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'planos_obra_tramite_fk') then
    alter table planos_obra add constraint planos_obra_tramite_fk foreign key (tramite_id, empresa_id) references tramites_obra (id, empresa_id) on delete restrict;
  end if;
end $$;

drop trigger if exists t_historial on tramites_obra;
create trigger t_historial after insert or update or delete on tramites_obra for each row execute function registrar_historial();
drop trigger if exists t_sin_borrar on tramites_obra;
create trigger t_sin_borrar before delete on tramites_obra for each row execute function impedir_borrado();
alter table tramites_obra enable row level security;
revoke all on tramites_obra from anon;
grant select, insert, update on tramites_obra to authenticated;
drop policy if exists p_ver on tramites_obra;
drop policy if exists p_crear on tramites_obra;
drop policy if exists p_cambiar on tramites_obra;
create policy p_ver on tramites_obra for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on tramites_obra for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on tramites_obra for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));
