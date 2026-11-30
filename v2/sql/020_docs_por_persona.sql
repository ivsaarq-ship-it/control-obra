-- 020: Documentos ligados a un proveedor o a una persona (su carpeta). Repetible.
alter table planos_obra add column if not exists proveedor_id uuid;
alter table planos_obra add column if not exists trabajador_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'planos_obra_proveedor_fk') then
    alter table planos_obra add constraint planos_obra_proveedor_fk foreign key (proveedor_id, empresa_id) references proveedores (id, empresa_id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'planos_obra_trabajador_fk') then
    alter table planos_obra add constraint planos_obra_trabajador_fk foreign key (trabajador_id, empresa_id) references trabajadores (id, empresa_id) on delete restrict;
  end if;
end $$;
