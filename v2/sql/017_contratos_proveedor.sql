-- 017: Presupuesto por proveedor en cada proyecto (herrero, carpintero...): presupuesto, anticipos, abonos, saldo,
-- clave para ligarlo a partidas de Generadores (ej. "001") y campos extra libres. Repetible.
create table if not exists contratos_proveedor (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  proveedor_id uuid not null,
  presupuesto numeric(18, 2) not null default 0 check (presupuesto >= 0),
  clave text,                                   -- liga con partidas de Generadores cuya clave empiece igual
  extras jsonb not null default '[]'::jsonb,    -- [{campo, valor}]
  notas text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (proveedor_id, empresa_id) references proveedores (id, empresa_id) on delete restrict
);
create unique index if not exists u_contrato_proveedor on contratos_proveedor (proyecto_id, proveedor_id) where archivado_en is null;

alter table pagos add column if not exists contrato_proveedor_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pagos_contrato_proveedor_fk') then
    alter table pagos add constraint pagos_contrato_proveedor_fk foreign key (contrato_proveedor_id, empresa_id) references contratos_proveedor (id, empresa_id) on delete restrict;
  end if;
end $$;

create or replace view v_contratos_proveedor with (security_invoker = true) as
select k.id as contrato_id, k.empresa_id, k.proyecto_id, k.proveedor_id, p.nombre as proveedor, p.giro, p.telefono,
       k.presupuesto, k.clave, k.extras, k.notas,
       coalesce(sum(g.monto) filter (where g.referencia = 'anticipo'), 0) as anticipo,
       coalesce(sum(g.monto), 0) as pagado,
       k.presupuesto - coalesce(sum(g.monto), 0) as saldo
  from contratos_proveedor k
  join proveedores p on p.id = k.proveedor_id
  left join pagos g on g.contrato_proveedor_id = k.id and g.cancelado_en is null
 where k.archivado_en is null
 group by k.id, p.nombre, p.giro, p.telefono;

drop trigger if exists t_historial on contratos_proveedor;
create trigger t_historial after insert or update or delete on contratos_proveedor for each row execute function registrar_historial();
drop trigger if exists t_sin_borrar on contratos_proveedor;
create trigger t_sin_borrar before delete on contratos_proveedor for each row execute function impedir_borrado();
alter table contratos_proveedor enable row level security;
revoke all on contratos_proveedor from anon;
grant select, insert, update on contratos_proveedor to authenticated;
drop policy if exists p_ver on contratos_proveedor;
drop policy if exists p_crear on contratos_proveedor;
drop policy if exists p_cambiar on contratos_proveedor;
create policy p_ver on contratos_proveedor for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on contratos_proveedor for insert to authenticated with check (puede_escribir(empresa_id));
create policy p_cambiar on contratos_proveedor for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id));
grant select on v_contratos_proveedor to authenticated;
revoke all on v_contratos_proveedor from anon;
