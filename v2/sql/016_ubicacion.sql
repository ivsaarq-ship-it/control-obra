-- 016: Ubicación del proyecto en el mapa. Repetible.
alter table proyectos add column if not exists latitud numeric(10, 7);
alter table proyectos add column if not exists longitud numeric(10, 7);
