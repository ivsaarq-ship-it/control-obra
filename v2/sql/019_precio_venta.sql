-- 019: Precio de venta o contrato del proyecto (para calcular la utilidad). Repetible.
alter table proyectos add column if not exists precio_venta numeric(18, 2) check (precio_venta >= 0);
