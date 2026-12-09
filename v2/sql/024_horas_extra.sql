-- Horas extra por persona y día (en pesos). Suman a la raya de la semana, igual que los días trabajados.
alter table asistencias add column if not exists extra numeric(18, 2) not null default 0 check (extra >= 0);
