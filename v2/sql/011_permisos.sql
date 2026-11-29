-- 011: Documentación: tipo "permisos y licencias". Repetible.
alter table planos_obra drop constraint if exists planos_obra_disciplina_check;
alter table planos_obra add constraint planos_obra_disciplina_check
  check (disciplina in ('arquitectonico', 'estructural', 'instalaciones', 'presupuesto', 'contrato', 'permiso', 'otro'));
