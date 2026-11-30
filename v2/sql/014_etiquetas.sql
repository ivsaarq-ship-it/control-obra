-- 014: Nombres personalizados de las secciones de la app por empresa (Control, Pagos, Calendario...). Repetible.
alter table empresas add column if not exists etiquetas jsonb not null default '{}'::jsonb;
