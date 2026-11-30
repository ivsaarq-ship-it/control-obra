-- 021: Utilidad que se planea ganar en cada obra (la captura el dueño). Repetible.
alter table proyectos add column if not exists utilidad_meta numeric(18, 2) check (utilidad_meta >= 0);
