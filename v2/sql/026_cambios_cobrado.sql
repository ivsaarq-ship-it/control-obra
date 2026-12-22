-- Extras y cambios: fecha en que se cobró al cliente. Estatus en pantalla: pendiente → aprobado → cobrado.
-- «Cobrado» no es un estado nuevo: es un cambio aprobado con fecha de cobro, así las sumas de aprobados no cambian.
alter table cambios add column if not exists cobrado_en date;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'cambios_cobrado_aprobado') then
    alter table cambios add constraint cambios_cobrado_aprobado check (cobrado_en is null or estado = 'aprobado');
  end if;
end $$;
