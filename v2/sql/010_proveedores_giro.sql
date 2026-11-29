-- 010: Giro de cada proveedor (concreto, herrería, carpintería...) para tenerlos a la mano por oficio. Repetible.
alter table proveedores add column if not exists giro text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'proveedores_giro_ck') then
    alter table proveedores add constraint proveedores_giro_ck check (giro is null or giro in
      ('concreto', 'herreria', 'carpinteria', 'fontaneria', 'electricidad', 'tablaroca', 'materiales', 'otro'));
  end if;
end $$;
