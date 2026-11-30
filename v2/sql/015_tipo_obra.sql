-- 015: Tipo de obra del proyecto (casa, locales, remodelación...). Repetible.
alter table proyectos add column if not exists tipo_obra text;
