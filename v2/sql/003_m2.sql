-- Control de Obra v2 · 003 · m² de construcción por proyecto (para costo por m²).
alter table proyectos add column if not exists m2_construccion numeric(12, 2) check (m2_construccion is null or m2_construccion > 0);
