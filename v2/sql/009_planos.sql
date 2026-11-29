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
