-- 004: Personas (mano de obra). Contrato por trabajador y proyecto; pagos (anticipo, abono, finiquito) que salen de una caja.
-- Repetible: se puede correr varias veces sin romper nada.

create table if not exists contratos_mano_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  trabajador_id uuid not null,
  forma_pago text not null default 'destajo' check (forma_pago in ('destajo', 'dia', 'semana')),
  monto_contratado numeric(18, 2) not null default 0 check (monto_contratado >= 0),
  avance_real numeric(5, 2) not null default 0 check (avance_real between 0 and 100), -- lo captura el usuario a mano
  finiquitado boolean not null default false,
  notas text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  foreign key (trabajador_id, empresa_id) references trabajadores (id, empresa_id) on delete restrict,
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);

create table if not exists pagos_mano_obra (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  contrato_id uuid not null,
  caja_id uuid not null,
  tipo text not null default 'abono' check (tipo in ('anticipo', 'abono', 'finiquito')),
  monto numeric(18, 2) not null check (monto > 0),
  fecha date not null default current_date,
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (contrato_id, empresa_id) references contratos_mano_obra (id, empresa_id) on delete restrict,
  foreign key (caja_id, empresa_id) references cajas (id, empresa_id) on delete restrict
);
create index if not exists i_pagos_mano_obra_contrato on pagos_mano_obra (contrato_id);
create index if not exists i_contratos_mano_obra_proyecto on contratos_mano_obra (proyecto_id);

-- Saldo por persona: lo dado, lo que falta, % por pagos (automático) vs % real (a mano) y préstamos vivos.
create or replace view v_contratos_saldo with (security_invoker = true) as
select k.id as contrato_id, k.empresa_id, k.proyecto_id, k.trabajador_id, t.nombre as trabajador, t.oficio, k.forma_pago,
       k.monto_contratado, coalesce(p.pagado, 0) as pagado, k.monto_contratado - coalesce(p.pagado, 0) as falta,
       case when k.monto_contratado > 0 then round(100 * coalesce(p.pagado, 0) / k.monto_contratado, 1) end as avance_pagado,
       k.avance_real, k.finiquitado, coalesce(pr.prestado, 0) as prestado
  from contratos_mano_obra k
  join trabajadores t on t.id = k.trabajador_id
  left join lateral (select sum(monto) as pagado from pagos_mano_obra where contrato_id = k.id and cancelado_en is null) p on true
  left join lateral (select sum(saldo) as prestado from v_prestamos_saldo
                      where trabajador_id = k.trabajador_id and (proyecto_id = k.proyecto_id or proyecto_id is null)) pr on true
 where k.archivado_en is null;

-- Las cajas también bajan con los pagos de mano de obra.
create or replace view v_cajas_saldo with (security_invoker = true) as
select c.id as caja_id, c.empresa_id, c.proyecto_id, c.nombre, c.tipo, c.responsable,
       coalesce(m.entradas, 0) + coalesce(ab.entradas, 0) as entradas,
       coalesce(m.salidas, 0) + coalesce(pg.salidas, 0) + coalesce(pr.salidas, 0) + coalesce(pm.salidas, 0) as salidas,
       coalesce(pg.salidas, 0) as pagado_desde_caja,
       coalesce(m.entradas, 0) + coalesce(ab.entradas, 0) - coalesce(m.salidas, 0) - coalesce(pg.salidas, 0) - coalesce(pr.salidas, 0) - coalesce(pm.salidas, 0) as saldo
  from cajas c
  left join lateral (select sum(monto) filter (where tipo in ('aportacion', 'transferencia_entrada', 'ajuste_entrada')) as entradas,
                            sum(monto) filter (where tipo in ('retiro', 'transferencia_salida', 'ajuste_salida')) as salidas
                       from movimientos_caja where caja_id = c.id and cancelado_en is null) m on true
  left join lateral (select sum(monto) as salidas from pagos where caja_id = c.id and cancelado_en is null) pg on true
  left join lateral (select sum(monto) as salidas from prestamos where caja_id = c.id and cancelado_en is null) pr on true
  left join lateral (select sum(monto) as entradas from abonos_prestamo where caja_id = c.id and forma = 'efectivo' and cancelado_en is null) ab on true
  left join lateral (select sum(monto) as salidas from pagos_mano_obra where caja_id = c.id and cancelado_en is null) pm on true
 where c.archivado_en is null;

-- Un pago no puede ir a un contrato archivado.
create or replace function validar_pago_mano_obra() returns trigger language plpgsql set search_path = public as $$
begin
  if exists (select 1 from contratos_mano_obra where id = new.contrato_id and archivado_en is not null) then
    raise exception 'Ese contrato está archivado';
  end if;
  return new;
end $$;
drop trigger if exists t_validar_pago_mano_obra on pagos_mano_obra;
create trigger t_validar_pago_mano_obra before insert on pagos_mano_obra for each row execute function validar_pago_mano_obra();

do $$
declare t text;
begin
  foreach t in array array['contratos_mano_obra', 'pagos_mano_obra'] loop
    execute format('drop trigger if exists t_historial on %I', t);
    execute format('create trigger t_historial after insert or update or delete on %I for each row execute function registrar_historial()', t);
    execute format('drop trigger if exists t_sin_borrar on %I', t);
    execute format('create trigger t_sin_borrar before delete on %I for each row execute function impedir_borrado()', t);
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('drop policy if exists p_ver on %I', t);
    execute format('drop policy if exists p_crear on %I', t);
    execute format('drop policy if exists p_cambiar on %I', t);
    execute format('create policy p_ver on %I for select to authenticated using (es_miembro(empresa_id))', t);
    execute format('create policy p_crear on %I for insert to authenticated with check (puede_escribir(empresa_id))', t);
    execute format('create policy p_cambiar on %I for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id))', t);
  end loop;
end $$;
drop trigger if exists t_solo_cancelar on pagos_mano_obra;
create trigger t_solo_cancelar before update on pagos_mano_obra for each row execute function solo_cancelar();

grant select on v_contratos_saldo, v_cajas_saldo to authenticated;
revoke all on v_contratos_saldo, v_cajas_saldo from anon;
