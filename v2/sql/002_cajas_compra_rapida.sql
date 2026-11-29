-- Control de Obra v2 · 002 · Cajas (grande, chica, banco), préstamos y anticipos, compra rápida
-- Requiere 001_base.sql. Solo agrega; se puede correr dos veces sin dañar datos.

begin;

-- ───────────────────────── Cajas ─────────────────────────
-- De dónde sale el dinero. La caja chica es una caja a cargo de una persona:
-- entregarle fondo es un traspaso (no es gasto); sus tickets son los pagos hechos desde ella.
create table if not exists cajas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete restrict,
  proyecto_id uuid,
  nombre text not null check (trim(nombre) <> ''),
  tipo text not null check (tipo in ('grande', 'chica', 'banco')),
  responsable text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);

-- Dinero que entra o se mueve entre cajas. NO es gasto de obra.
create table if not exists movimientos_caja (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  caja_id uuid not null,
  tipo text not null check (tipo in ('aportacion', 'retiro', 'transferencia_salida', 'transferencia_entrada', 'ajuste_entrada', 'ajuste_salida')),
  monto numeric(18, 2) not null check (monto > 0),
  fecha date not null default current_date,
  transferencia_id uuid,
  origen text,
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (caja_id, empresa_id) references cajas (id, empresa_id) on delete restrict,
  check (tipo not in ('transferencia_salida', 'transferencia_entrada') or transferencia_id is not null),
  check (tipo not in ('ajuste_entrada', 'ajuste_salida') or coalesce(trim(notas), '') <> '')
);

-- Negativos permitidos: pago negativo = reembolso (dinero que regresa); precio negativo = descuento.
alter table pagos drop constraint if exists pagos_monto_check;
alter table pagos add constraint pagos_monto_check check (monto <> 0);
alter table compra_lineas drop constraint if exists compra_lineas_precio_unitario_check;

-- Cada pago puede decir de qué caja salió.
alter table pagos add column if not exists caja_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pagos_caja_fk') then
    alter table pagos add constraint pagos_caja_fk foreign key (caja_id, empresa_id) references cajas (id, empresa_id) on delete restrict;
  end if;
end $$;

-- ───────────────────────── Trabajadores, préstamos y anticipos ─────────────────────────
create table if not exists trabajadores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete restrict,
  nombre text not null check (trim(nombre) <> ''),
  oficio text,
  telefono text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id)
);

-- Préstamo o anticipo a un trabajador: sale de una caja, no es gasto de obra.
create table if not exists prestamos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  trabajador_id uuid not null,
  proyecto_id uuid,
  caja_id uuid not null,
  tipo text not null default 'prestamo' check (tipo in ('prestamo', 'anticipo')),
  monto numeric(18, 2) not null check (monto > 0),
  fecha date not null default current_date,
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (id, empresa_id),
  foreign key (trabajador_id, empresa_id) references trabajadores (id, empresa_id) on delete restrict,
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (caja_id, empresa_id) references cajas (id, empresa_id) on delete restrict
);

-- Abono: se registra a mano y con confirmación; nunca se descuenta solo.
create table if not exists abonos_prestamo (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  prestamo_id uuid not null,
  monto numeric(18, 2) not null check (monto > 0),
  fecha date not null default current_date,
  forma text not null check (forma in ('efectivo', 'descuento_raya')),
  caja_id uuid,
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (prestamo_id, empresa_id) references prestamos (id, empresa_id) on delete restrict,
  foreign key (caja_id, empresa_id) references cajas (id, empresa_id) on delete restrict,
  check (forma <> 'efectivo' or caja_id is not null)
);

create or replace function validar_abono() returns trigger language plpgsql set search_path = public as $$
declare v_saldo numeric;
begin
  select p.monto - coalesce((select sum(a.monto) from abonos_prestamo a where a.prestamo_id = p.id and a.cancelado_en is null), 0)
    into v_saldo from prestamos p where p.id = new.prestamo_id and p.cancelado_en is null;
  if v_saldo is null then raise exception 'El préstamo no existe o está cancelado.'; end if;
  if new.monto > v_saldo then raise exception 'El abono (%) es mayor que lo que debe (%).', new.monto, v_saldo; end if;
  return new;
end $$;

-- Transferencia entre cajas en un solo paso (ej. fondo de caja chica).
create or replace function registrar_transferencia(p_de uuid, p_a uuid, p_monto numeric, p_notas text default null,
                                                   p_id uuid default null) returns uuid
language plpgsql set search_path = public as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid()); v_emp uuid;
begin
  if exists (select 1 from movimientos_caja where transferencia_id = v_id) then return v_id; end if;
  if p_de = p_a then raise exception 'La transferencia debe ser entre cajas distintas.'; end if;
  select empresa_id into v_emp from cajas where id = p_de;
  insert into movimientos_caja (empresa_id, caja_id, tipo, monto, transferencia_id, notas)
  values (v_emp, p_de, 'transferencia_salida', p_monto, v_id, p_notas),
         (v_emp, p_a, 'transferencia_entrada', p_monto, v_id, p_notas);
  return v_id;
end $$;

create or replace function validar_transferencia() returns trigger language plpgsql set search_path = public as $$
declare v_n int; v_s int; v_m int;
begin
  if new.transferencia_id is null then return null; end if;
  select count(*), count(*) filter (where tipo = 'transferencia_salida'), count(distinct monto)
    into v_n, v_s, v_m from movimientos_caja where transferencia_id = new.transferencia_id and cancelado_en is null;
  if v_n not in (0, 2) or (v_n = 2 and (v_s <> 1 or v_m <> 1)) then
    raise exception 'Una transferencia necesita una salida y una entrada por el mismo monto.';
  end if;
  return null;
end $$;

-- ───────────────────────── Vistas ─────────────────────────

-- Saldo de cada caja. En caja chica, el saldo es lo que falta por comprobar.
create or replace view v_cajas_saldo with (security_invoker = true) as
select c.id as caja_id, c.empresa_id, c.proyecto_id, c.nombre, c.tipo, c.responsable,
       coalesce(m.entradas, 0) + coalesce(ab.entradas, 0) as entradas,
       coalesce(m.salidas, 0) + coalesce(pg.salidas, 0) + coalesce(pr.salidas, 0) as salidas,
       coalesce(pg.salidas, 0) as pagado_desde_caja,
       coalesce(m.entradas, 0) + coalesce(ab.entradas, 0) - coalesce(m.salidas, 0) - coalesce(pg.salidas, 0) - coalesce(pr.salidas, 0) as saldo
  from cajas c
  left join lateral (select sum(monto) filter (where tipo in ('aportacion', 'transferencia_entrada', 'ajuste_entrada')) as entradas,
                            sum(monto) filter (where tipo in ('retiro', 'transferencia_salida', 'ajuste_salida')) as salidas
                       from movimientos_caja where caja_id = c.id and cancelado_en is null) m on true
  left join lateral (select sum(monto) as salidas from pagos where caja_id = c.id and cancelado_en is null) pg on true
  left join lateral (select sum(monto) as salidas from prestamos where caja_id = c.id and cancelado_en is null) pr on true
  left join lateral (select sum(monto) as entradas from abonos_prestamo where caja_id = c.id and forma = 'efectivo' and cancelado_en is null) ab on true
 where c.archivado_en is null;

-- Lo que debe cada trabajador.
create or replace view v_prestamos_saldo with (security_invoker = true) as
select p.id as prestamo_id, p.empresa_id, p.proyecto_id, p.trabajador_id, t.nombre as trabajador, p.tipo, p.fecha,
       p.monto, coalesce(a.abonado, 0) as abonado, p.monto - coalesce(a.abonado, 0) as saldo
  from prestamos p join trabajadores t on t.id = p.trabajador_id
  left join lateral (select sum(monto) as abonado from abonos_prestamo where prestamo_id = p.id and cancelado_en is null) a on true
 where p.cancelado_en is null;

-- Se agrega al resumen de compras: anticipo pagado que todavía no se recibe.
create or replace view v_compras_resumen with (security_invoker = true) as
select c.id as compra_id, c.empresa_id, c.proyecto_id, c.proveedor_id, c.fecha, c.folio, c.estado,
  round(case when c.estado = 'cancelada' then 0 else coalesce(l.importe, 0) end * f.factor, 2) as comprometido,
  round(coalesce(r.valor, 0) * f.factor, 2) as recibido,
  coalesce(d.facturado, 0) as facturado,
  coalesce(p.pagado, 0) as pagado,
  round(case when c.estado = 'cancelada' then 0 else coalesce(l.importe, 0) end * f.factor, 2) - coalesce(p.pagado, 0) as por_pagar,
  greatest(coalesce(p.pagado, 0) - round(coalesce(r.valor, 0) * f.factor, 2), 0) as anticipo_sin_recibir
from compras c
cross join lateral (select case when c.precios_incluyen_iva then 1::numeric else 1 + c.tasa_iva end as factor) f
left join lateral (select sum(importe) as importe from compra_lineas
                   where compra_id = c.id and cancelado_en is null) l on true
left join lateral (select sum(case when r.tipo = 'recepcion' then r.cantidad else -r.cantidad end * cl.precio_unitario) as valor
                   from recepciones r join compra_lineas cl on cl.id = r.compra_linea_id
                   where cl.compra_id = c.id and r.cancelado_en is null) r on true
left join lateral (select sum(total) as facturado from documentos
                   where compra_id = c.id and cancelado_en is null and tipo in ('factura_cfdi', 'ticket', 'nota')) d on true
left join lateral (select sum(monto) as pagado from pagos
                   where compra_id = c.id and cancelado_en is null) p on true;

-- Por local: presupuesto base contra lo comprometido (para la gráfica del tablero).
create or replace view v_costo_local with (security_invoker = true) as
with pres as (
  select pr.proyecto_id, coalesce(pa.local_id, '00000000-0000-0000-0000-000000000000'::uuid) as k, sum(pa.importe) as presupuesto
    from partidas pa join presupuestos pr on pr.id = pa.presupuesto_id
   where pr.estado = 'base' group by 1, 2),
comp as (
  select c.proyecto_id, coalesce(cl.local_id, '00000000-0000-0000-0000-000000000000'::uuid) as k,
         sum(round(cl.importe * case when c.precios_incluyen_iva then 1 else 1 + c.tasa_iva end, 2)) as comprometido
    from compra_lineas cl join compras c on c.id = cl.compra_id
   where cl.cancelado_en is null and c.estado <> 'cancelada' group by 1, 2)
select coalesce(p.proyecto_id, c.proyecto_id) as proyecto_id,
       nullif(coalesce(p.k, c.k), '00000000-0000-0000-0000-000000000000'::uuid) as local_id,
       coalesce(p.presupuesto, 0) as presupuesto, coalesce(c.comprometido, 0) as comprometido
  from pres p full join comp c on c.proyecto_id = p.proyecto_id and c.k = p.k;

-- ───────────────────────── Compra rápida (todo en un solo guardado) ─────────────────────────
-- Crea compra + renglones + (entrega si ya llegó) + (pago total o parcial) + (comprobante).
-- Si se manda dos veces con el mismo id, no duplica.
create or replace function registrar_compra_rapida(p jsonb) returns uuid
language plpgsql set search_path = public as $$
declare
  v_compra uuid := coalesce((p->>'id')::uuid, gen_random_uuid());
  v_proy uuid := (p->>'proyecto_id')::uuid;
  v_emp uuid; v_prov uuid := (p->>'proveedor_id')::uuid; v_mat uuid; v_linea uuid; l jsonb;
  v_pago numeric := coalesce((p->>'pago_monto')::numeric, 0);
begin
  if exists (select 1 from compras where id = v_compra) then return v_compra; end if;
  select empresa_id into v_emp from proyectos where id = v_proy;
  if v_emp is null then raise exception 'Proyecto no encontrado.'; end if;
  if jsonb_array_length(coalesce(p->'lineas', '[]'::jsonb)) = 0 then raise exception 'Agrega al menos un renglón.'; end if;

  if v_prov is null and coalesce(trim(p->>'proveedor_nombre'), '') <> '' then
    select id into v_prov from proveedores
     where empresa_id = v_emp and lower(trim(nombre)) = lower(trim(p->>'proveedor_nombre')) and archivado_en is null limit 1;
    if v_prov is null then
      insert into proveedores (empresa_id, nombre) values (v_emp, trim(p->>'proveedor_nombre')) returning id into v_prov;
    end if;
  end if;

  insert into compras (id, empresa_id, proyecto_id, proveedor_id, fecha, folio, precios_incluyen_iva, notas)
  values (v_compra, v_emp, v_proy, v_prov, coalesce((p->>'fecha')::date, current_date), p->>'folio',
          coalesce((p->>'precios_incluyen_iva')::boolean, true), p->>'notas');

  for l in select * from jsonb_array_elements(p->'lineas') loop
    v_mat := (l->>'material_id')::uuid;
    if v_mat is null and coalesce((l->>'es_material')::boolean, false) then
      select id into v_mat from materiales
       where empresa_id = v_emp and lower(trim(nombre)) = lower(trim(l->>'descripcion'))
         and lower(trim(unidad)) = lower(trim(coalesce(l->>'unidad', 'pza'))) and archivado_en is null limit 1;
      if v_mat is null then
        insert into materiales (empresa_id, nombre, unidad) values (v_emp, trim(l->>'descripcion'), trim(coalesce(l->>'unidad', 'pza'))) returning id into v_mat;
      end if;
    end if;
    insert into compra_lineas (empresa_id, compra_id, material_id, descripcion, unidad, cantidad, precio_unitario, local_id, partida_id)
    values (v_emp, v_compra, v_mat, l->>'descripcion', l->>'unidad', (l->>'cantidad')::numeric, (l->>'precio_unitario')::numeric,
            (l->>'local_id')::uuid, (l->>'partida_id')::uuid)
    returning id into v_linea;
    if coalesce((p->>'ya_llego')::boolean, false) then
      insert into recepciones (empresa_id, compra_linea_id, cantidad, local_id, fecha)
      values (v_emp, v_linea, (l->>'cantidad')::numeric, (l->>'local_id')::uuid, coalesce((p->>'fecha')::date, current_date));
    end if;
  end loop;

  if v_pago > 0 then
    insert into pagos (empresa_id, proyecto_id, compra_id, monto, metodo, caja_id, fecha)
    values (v_emp, v_proy, v_compra, v_pago, p->>'pago_metodo', (p->>'caja_id')::uuid, coalesce((p->>'fecha')::date, current_date));
  end if;

  if coalesce(p->>'comprobante_tipo', '') <> '' then
    insert into documentos (empresa_id, compra_id, tipo, folio, fecha, total, archivo_url, archivo_nombre)
    values (v_emp, v_compra, p->>'comprobante_tipo', p->>'folio', coalesce((p->>'fecha')::date, current_date),
            (p->>'comprobante_total')::numeric, p->>'archivo_url', p->>'archivo_nombre');
  end if;
  return v_compra;
end $$;

-- ───────────────────────── Disparadores, seguridad y permisos ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['cajas', 'movimientos_caja', 'trabajadores', 'prestamos', 'abonos_prestamo'] loop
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
  foreach t in array array['movimientos_caja', 'prestamos', 'abonos_prestamo'] loop
    execute format('drop trigger if exists t_solo_cancelar on %I', t);
    execute format('create trigger t_solo_cancelar before update on %I for each row execute function solo_cancelar()', t);
  end loop;
end $$;

drop trigger if exists t_validar_abono on abonos_prestamo;
create trigger t_validar_abono before insert on abonos_prestamo for each row execute function validar_abono();
drop trigger if exists t_validar_transferencia on movimientos_caja;
create constraint trigger t_validar_transferencia after insert or update on movimientos_caja
  deferrable initially deferred for each row execute function validar_transferencia();

grant select on v_cajas_saldo, v_prestamos_saldo, v_compras_resumen, v_costo_local to authenticated;
revoke all on v_cajas_saldo, v_prestamos_saldo, v_compras_resumen, v_costo_local from anon;
grant execute on function registrar_compra_rapida(jsonb), registrar_transferencia(uuid, uuid, numeric, text, uuid) to authenticated;
revoke execute on function registrar_compra_rapida(jsonb), registrar_transferencia(uuid, uuid, numeric, text, uuid) from anon, public;

commit;
