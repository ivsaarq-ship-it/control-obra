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
