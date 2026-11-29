-- Control de Obra v2 · 001 · Cimientos y núcleo financiero
-- Crea tablas NUEVAS junto a las de la v1. No modifica ni borra nada existente.
-- Reglas: nada se borra (se archiva o se cancela con motivo), todo cambio queda en historial,
-- cada empresa ve solo sus datos, el presupuesto base no cambia una vez aprobado.

begin;

-- ───────────────────────── Funciones de apoyo ─────────────────────────

-- Historial: quién cambió qué, cuándo y cuál era el valor anterior.
create table if not exists historial (
  id bigint generated always as identity primary key,
  empresa_id uuid,
  tabla text not null,
  registro_id uuid,
  accion text not null,
  antes jsonb,
  despues jsonb,
  usuario uuid,
  cuando timestamptz not null default now()
);

create or replace function registrar_historial() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_fila jsonb := coalesce(v_new, v_old);
begin
  insert into historial (empresa_id, tabla, registro_id, accion, antes, despues, usuario)
  values (coalesce((v_fila->>'empresa_id')::uuid, (v_fila->>'id')::uuid), tg_table_name,
          (v_fila->>'id')::uuid, lower(tg_op), v_old, v_new, auth.uid());
  return coalesce(new, old);
end $$;

-- Nada se borra: se archiva (catálogos) o se cancela con motivo (movimientos).
create or replace function impedir_borrado() returns trigger language plpgsql as $$
begin
  raise exception 'No se borra en %: archívalo o cancélalo con motivo.', tg_table_name;
end $$;

-- Movimientos confirmados (recepciones, consumos, pagos, comprobantes): no se editan.
-- Solo se cancelan con motivo; la corrección es capturar uno nuevo.
create or replace function solo_cancelar() returns trigger language plpgsql as $$
begin
  if old.cancelado_en is not null then
    raise exception 'Este registro ya está cancelado.';
  end if;
  if new.cancelado_en is null or coalesce(trim(new.motivo_cancelacion), '') = '' then
    raise exception 'Este registro no se edita: cancélalo con motivo y captura uno nuevo.';
  end if;
  if (to_jsonb(new) - 'cancelado_en' - 'motivo_cancelacion' - 'cancelado_por')
     <> (to_jsonb(old) - 'cancelado_en' - 'motivo_cancelacion' - 'cancelado_por') then
    raise exception 'Al cancelar solo se registra el motivo; no se cambian otros datos.';
  end if;
  new.cancelado_por := auth.uid();
  return new;
end $$;

-- ───────────────────────── Empresas y acceso ─────────────────────────

create table if not exists empresas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (trim(nombre) <> ''),
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz
);

create table if not exists empresa_miembros (
  empresa_id uuid not null references empresas (id) on delete restrict,
  usuario_id uuid not null,
  rol text not null check (rol in ('dueno', 'admin', 'captura', 'lectura')),
  creado_en timestamptz not null default now(),
  archivado_en timestamptz,
  primary key (empresa_id, usuario_id)
);

create or replace function es_miembro(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empresa_miembros m
                 where m.empresa_id = p_empresa and m.usuario_id = auth.uid() and m.archivado_en is null);
$$;

create or replace function puede_escribir(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empresa_miembros m
                 where m.empresa_id = p_empresa and m.usuario_id = auth.uid() and m.archivado_en is null
                   and m.rol in ('dueno', 'admin', 'captura'));
$$;

create or replace function puede_administrar(p_empresa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from empresa_miembros m
                 where m.empresa_id = p_empresa and m.usuario_id = auth.uid() and m.archivado_en is null
                   and m.rol in ('dueno', 'admin'));
$$;

-- Quien crea una empresa queda como dueño.
create or replace function empresa_nueva_dueno() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Inicia sesión para crear una empresa.'; end if;
  insert into empresa_miembros (empresa_id, usuario_id, rol) values (new.id, auth.uid(), 'dueno');
  return new;
end $$;

-- ───────────────────────── Proyecto, locales, presupuesto ─────────────────────────

create table if not exists proyectos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete restrict,
  nombre text not null check (trim(nombre) <> ''),
  ubicacion text,
  estado text not null default 'planeacion' check (estado in ('planeacion', 'obra', 'entregado')),
  fecha_inicio date,
  notas text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id)
);

-- Local o zona común dentro del proyecto.
create table if not exists locales (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  nombre text not null check (trim(nombre) <> ''),
  tipo text not null default 'local' check (tipo in ('local', 'zona_comun')),
  area_m2 numeric(12, 2) check (area_m2 is null or area_m2 >= 0),
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);

-- Versiones de presupuesto. 'borrador' se edita; 'base' queda congelado; 'reemplazado' es historia.
create table if not exists presupuestos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  version int not null check (version > 0),
  nombre text not null default 'Presupuesto',
  estado text not null default 'borrador' check (estado in ('borrador', 'base', 'reemplazado')),
  congelado_en timestamptz,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  unique (proyecto_id, version),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);
create unique index if not exists presupuestos_una_base on presupuestos (proyecto_id) where estado = 'base';

create table if not exists partidas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  presupuesto_id uuid not null,
  local_id uuid,
  capitulo text,
  clave text,
  descripcion text not null check (trim(descripcion) <> ''),
  unidad text,
  cantidad numeric(16, 4) not null default 0 check (cantidad >= 0),
  precio_unitario numeric(16, 2) not null default 0 check (precio_unitario >= 0),
  importe numeric(18, 2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  orden int not null default 0,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (id, empresa_id),
  foreign key (presupuesto_id, empresa_id) references presupuestos (id, empresa_id) on delete restrict,
  foreign key (local_id, empresa_id) references locales (id, empresa_id) on delete restrict
);

-- Solo un borrador se edita. El base congelado no cambia: lo nuevo va como cambio o como nueva versión.
create or replace function partidas_solo_en_borrador() returns trigger language plpgsql as $$
declare v_estado text;
begin
  select estado into v_estado from presupuestos
   where id = coalesce(case when tg_op <> 'DELETE' then new.presupuesto_id end, old.presupuesto_id);
  if v_estado is distinct from 'borrador' then
    raise exception 'El presupuesto % está congelado: registra un cambio o crea una nueva versión.', coalesce(v_estado, '?');
  end if;
  if tg_op = 'UPDATE' and new.presupuesto_id <> old.presupuesto_id then
    raise exception 'Una partida no se mueve de presupuesto.';
  end if;
  return coalesce(new, old);
end $$;

-- Estados del presupuesto: borrador → base (se congela). Base → reemplazado solo al aprobar otra versión.
create or replace function presupuestos_estados() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.estado <> 'borrador' then raise exception 'Un presupuesto nace como borrador.'; end if;
    return new;
  end if;
  if new.proyecto_id <> old.proyecto_id or new.version <> old.version then
    raise exception 'No se cambia el proyecto ni la versión de un presupuesto.';
  end if;
  if old.estado = 'borrador' and new.estado = 'base' then
    new.congelado_en := now();
  elsif old.estado = 'base' and new.estado = 'reemplazado' then
    if current_setting('control_obra.reemplazando', true) is distinct from 'si' then
      raise exception 'El base solo se reemplaza al aprobar otra versión.';
    end if;
  elsif old.estado <> new.estado then
    raise exception 'Cambio de estado no permitido: % → %.', old.estado, new.estado;
  elsif old.estado <> 'borrador' and new.congelado_en is distinct from old.congelado_en then
    raise exception 'La fecha de congelado no se cambia.';
  end if;
  return new;
end $$;

-- Aprobar una versión: la anterior base pasa a 'reemplazado' y esta queda congelada como base.
create or replace function aprobar_presupuesto(p_presupuesto uuid) returns void
language plpgsql set search_path = public as $$
declare v_proy uuid;
begin
  select proyecto_id into v_proy from presupuestos where id = p_presupuesto and estado = 'borrador';
  if v_proy is null then raise exception 'Solo se aprueba un borrador.'; end if;
  perform set_config('control_obra.reemplazando', 'si', true);
  update presupuestos set estado = 'reemplazado' where proyecto_id = v_proy and estado = 'base';
  perform set_config('control_obra.reemplazando', 'no', true);
  update presupuestos set estado = 'base' where id = p_presupuesto;
end $$;

-- Nueva versión: copia todas las partidas a un borrador; el original no se toca.
create or replace function nueva_version_presupuesto(p_origen uuid, p_nombre text default null) returns uuid
language plpgsql set search_path = public as $$
declare v_o presupuestos; v_nuevo uuid := gen_random_uuid();
begin
  select * into v_o from presupuestos where id = p_origen;
  if v_o.id is null then raise exception 'Presupuesto no encontrado.'; end if;
  insert into presupuestos (id, empresa_id, proyecto_id, version, nombre)
  values (v_nuevo, v_o.empresa_id, v_o.proyecto_id,
          (select max(version) + 1 from presupuestos where proyecto_id = v_o.proyecto_id),
          coalesce(p_nombre, v_o.nombre));
  insert into partidas (empresa_id, presupuesto_id, local_id, capitulo, clave, descripcion, unidad, cantidad, precio_unitario, orden)
  select empresa_id, v_nuevo, local_id, capitulo, clave, descripcion, unidad, cantidad, precio_unitario, orden
    from partidas where presupuesto_id = p_origen;
  return v_nuevo;
end $$;

-- Extras, reducciones y cambios: separados del base. Pendiente no cuenta como aprobado.
create table if not exists cambios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  local_id uuid,
  partida_id uuid,
  tipo text not null check (tipo in ('extra', 'reduccion', 'cambio')),
  descripcion text not null check (trim(descripcion) <> ''),
  importe numeric(18, 2) not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado')),
  motivo text,
  decidido_en timestamptz,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  check (tipo <> 'reduccion' or importe <= 0),
  check (tipo <> 'extra' or importe >= 0),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (local_id, empresa_id) references locales (id, empresa_id) on delete restrict,
  foreign key (partida_id, empresa_id) references partidas (id, empresa_id) on delete restrict
);

create or replace function cambios_estados() returns trigger language plpgsql as $$
begin
  if old.estado <> 'pendiente' and (new.estado <> old.estado or new.importe <> old.importe) then
    raise exception 'Un cambio % ya no se modifica; registra otro cambio.', old.estado;
  end if;
  if old.estado = 'pendiente' and new.estado <> 'pendiente' then new.decidido_en := now(); end if;
  return new;
end $$;

-- ───────────────────────── Compras, recepciones, comprobantes y pagos ─────────────────────────

create table if not exists proveedores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete restrict,
  nombre text not null check (trim(nombre) <> ''),
  rfc text,
  telefono text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id)
);

create table if not exists materiales (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references empresas (id) on delete restrict,
  nombre text not null check (trim(nombre) <> ''),
  unidad text not null check (trim(unidad) <> ''),
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  archivado_en timestamptz,
  unique (id, empresa_id),
  unique (empresa_id, nombre, unidad)
);

-- Una operación de compra (orden, ticket o contrato). Todo lo demás se liga a ella.
create table if not exists compras (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  proveedor_id uuid,
  fecha date not null default current_date,
  folio text,
  precios_incluyen_iva boolean not null default true,
  tasa_iva numeric(5, 4) not null default 0.16 check (tasa_iva >= 0 and tasa_iva < 1),
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada', 'cancelada')),
  motivo_cancelacion text,
  notas text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (id, empresa_id),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (proveedor_id, empresa_id) references proveedores (id, empresa_id) on delete restrict,
  check (estado <> 'cancelada' or coalesce(trim(motivo_cancelacion), '') <> '')
);

-- Renglón de compra: material (va a inventario) o servicio/otro (material_id vacío).
create table if not exists compra_lineas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  compra_id uuid not null,
  material_id uuid,
  descripcion text not null check (trim(descripcion) <> ''),
  unidad text,
  cantidad numeric(16, 4) not null check (cantidad > 0),
  precio_unitario numeric(16, 4) not null, -- negativo = descuento o bonificación
  importe numeric(18, 2) generated always as (round(cantidad * precio_unitario, 2)) stored,
  local_id uuid,
  partida_id uuid,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (id, empresa_id),
  foreign key (compra_id, empresa_id) references compras (id, empresa_id) on delete restrict,
  foreign key (material_id, empresa_id) references materiales (id, empresa_id) on delete restrict,
  foreign key (local_id, empresa_id) references locales (id, empresa_id) on delete restrict,
  foreign key (partida_id, empresa_id) references partidas (id, empresa_id) on delete restrict,
  check (cancelado_en is null or coalesce(trim(motivo_cancelacion), '') <> '')
);

-- Recepción total o parcial, o devolución. La cantidad siempre es positiva; el tipo da el sentido.
create table if not exists recepciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  compra_linea_id uuid not null,
  tipo text not null default 'recepcion' check (tipo in ('recepcion', 'devolucion')),
  fecha date not null default current_date,
  cantidad numeric(16, 4) not null check (cantidad > 0),
  local_id uuid,
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (compra_linea_id, empresa_id) references compra_lineas (id, empresa_id) on delete restrict,
  foreign key (local_id, empresa_id) references locales (id, empresa_id) on delete restrict
);

-- Factura CFDI, ticket, nota o cotización. Es comprobante: NO se suma como gasto.
create table if not exists documentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  compra_id uuid not null,
  tipo text not null check (tipo in ('cotizacion', 'orden', 'factura_cfdi', 'ticket', 'nota', 'otro')),
  folio text,
  uuid_cfdi text,
  fecha date,
  subtotal numeric(18, 2),
  iva numeric(18, 2),
  total numeric(18, 2),
  archivo_url text,
  archivo_nombre text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (compra_id, empresa_id) references compras (id, empresa_id) on delete restrict
);

-- Dinero que salió. Parcial o total. Ligado a su proyecto y, si aplica, a su compra.
create table if not exists pagos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  compra_id uuid,
  fecha date not null default current_date,
  monto numeric(18, 2) not null check (monto <> 0), -- negativo = reembolso (dinero que regresa)
  metodo text check (metodo in ('efectivo', 'transferencia', 'tarjeta', 'cheque', 'otro')),
  referencia text,
  notas text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (compra_id, empresa_id) references compras (id, empresa_id) on delete restrict
);

-- ───────────────────────── Inventario ─────────────────────────

-- Consumos, mermas, traspasos y ajustes. Las entradas vienen de recepciones.
create table if not exists movimientos_inventario (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  material_id uuid not null,
  local_id uuid,
  partida_id uuid,
  tipo text not null check (tipo in ('consumo', 'merma', 'traspaso_salida', 'traspaso_entrada', 'ajuste_entrada', 'ajuste_salida')),
  cantidad numeric(16, 4) not null check (cantidad > 0),
  fecha date not null default current_date,
  traspaso_id uuid,
  motivo text,
  cancelado_en timestamptz,
  motivo_cancelacion text,
  cancelado_por uuid,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict,
  foreign key (material_id, empresa_id) references materiales (id, empresa_id) on delete restrict,
  foreign key (local_id, empresa_id) references locales (id, empresa_id) on delete restrict,
  foreign key (partida_id, empresa_id) references partidas (id, empresa_id) on delete restrict,
  check (tipo not in ('traspaso_salida', 'traspaso_entrada') or traspaso_id is not null),
  check (tipo not in ('merma', 'ajuste_entrada', 'ajuste_salida') or coalesce(trim(motivo), '') <> '')
);

-- Importaciones: la misma huella de archivo no entra dos veces al mismo proyecto.
create table if not exists importaciones (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  proyecto_id uuid not null,
  tipo text not null,
  huella text not null,
  archivo_nombre text,
  filas int,
  creado_en timestamptz not null default now(),
  creado_por uuid default auth.uid(),
  unique (proyecto_id, tipo, huella),
  foreign key (proyecto_id, empresa_id) references proyectos (id, empresa_id) on delete restrict
);

-- ───────────────────────── Vistas (una sola fuente para cada total) ─────────────────────────

-- Por compra: comprometido, recibido, facturado, pagado y saldo. Son cifras distintas, no se suman entre sí.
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

-- Materiales por proyecto, local y material: comprado, recibido, devuelto, usado, mermas, traspasos, ajustes y existencia.
create or replace view v_existencias with (security_invoker = true) as
with mov as (
  select c.empresa_id, c.proyecto_id, cl.local_id, cl.material_id,
         cl.cantidad as comprado, 0::numeric as recibido, 0::numeric as devuelto, 0::numeric as consumido,
         0::numeric as merma, 0::numeric as traspasos, 0::numeric as ajustes
    from compra_lineas cl join compras c on c.id = cl.compra_id
   where cl.material_id is not null and cl.cancelado_en is null and c.estado <> 'cancelada'
  union all
  select c.empresa_id, c.proyecto_id, coalesce(r.local_id, cl.local_id), cl.material_id, 0,
         case when r.tipo = 'recepcion' then r.cantidad else 0 end,
         case when r.tipo = 'devolucion' then r.cantidad else 0 end, 0, 0, 0, 0
    from recepciones r join compra_lineas cl on cl.id = r.compra_linea_id join compras c on c.id = cl.compra_id
   where cl.material_id is not null and r.cancelado_en is null
  union all
  select m.empresa_id, m.proyecto_id, m.local_id, m.material_id, 0, 0, 0,
         case when m.tipo = 'consumo' then m.cantidad else 0 end,
         case when m.tipo = 'merma' then m.cantidad else 0 end,
         case m.tipo when 'traspaso_entrada' then m.cantidad when 'traspaso_salida' then -m.cantidad else 0 end,
         case m.tipo when 'ajuste_entrada' then m.cantidad when 'ajuste_salida' then -m.cantidad else 0 end
    from movimientos_inventario m
   where m.cancelado_en is null
)
select empresa_id, proyecto_id, local_id, material_id,
       sum(comprado) as comprado, sum(recibido) as recibido, sum(devuelto) as devuelto,
       sum(recibido) - sum(devuelto) as recibido_neto,
       sum(consumido) as consumido, sum(merma) as merma, sum(traspasos) as traspasos, sum(ajustes) as ajustes,
       sum(recibido) - sum(devuelto) - sum(consumido) - sum(merma) + sum(traspasos) + sum(ajustes) as existencia
  from mov
 group by empresa_id, proyecto_id, local_id, material_id;

-- Por proyecto: cada categoría por separado. Nunca se suman como si fueran gastos independientes.
create or replace view v_proyecto_finanzas with (security_invoker = true) as
select p.id as proyecto_id, p.empresa_id, p.nombre,
       coalesce(b.base, 0) as presupuesto_base,
       coalesce(ca.aprobados, 0) as cambios_aprobados,
       coalesce(ca.pendientes, 0) as cambios_pendientes,
       coalesce(b.base, 0) + coalesce(ca.aprobados, 0) as presupuesto_vigente,
       coalesce(cr.comprometido, 0) as comprometido,
       coalesce(cr.recibido, 0) as recibido,
       coalesce(pg.pagado, 0) as pagado,
       coalesce(cr.por_pagar, 0) as por_pagar
  from proyectos p
  left join lateral (select sum(pa.importe) as base from presupuestos pr join partidas pa on pa.presupuesto_id = pr.id
                     where pr.proyecto_id = p.id and pr.estado = 'base') b on true
  left join lateral (select sum(importe) filter (where estado = 'aprobado') as aprobados,
                            sum(importe) filter (where estado = 'pendiente') as pendientes
                       from cambios where proyecto_id = p.id and archivado_en is null) ca on true
  left join lateral (select sum(comprometido) as comprometido, sum(recibido) as recibido, sum(por_pagar) as por_pagar
                       from v_compras_resumen where proyecto_id = p.id) cr on true
  left join lateral (select sum(monto) as pagado from pagos where proyecto_id = p.id and cancelado_en is null) pg on true;

-- ───────────────────────── Validaciones de movimientos ─────────────────────────

create or replace function existencia(p_proyecto uuid, p_local uuid, p_material uuid) returns numeric
language sql stable set search_path = public as $$
  select coalesce(sum(existencia), 0) from v_existencias
   where proyecto_id = p_proyecto and local_id is not distinct from p_local and material_id = p_material;
$$;

-- Un movimiento no puede dejar existencia negativa; el local y la partida deben ser del mismo proyecto.
create or replace function validar_movimiento() returns trigger language plpgsql set search_path = public as $$
declare v_disp numeric;
begin
  if new.local_id is not null and not exists (select 1 from locales where id = new.local_id and proyecto_id = new.proyecto_id) then
    raise exception 'El local no es de este proyecto.';
  end if;
  if new.partida_id is not null and not exists (
       select 1 from partidas pa join presupuestos pr on pr.id = pa.presupuesto_id
        where pa.id = new.partida_id and pr.proyecto_id = new.proyecto_id) then
    raise exception 'La partida no es de este proyecto.';
  end if;
  if new.tipo in ('consumo', 'merma', 'traspaso_salida', 'ajuste_salida') then
    v_disp := existencia(new.proyecto_id, new.local_id, new.material_id);
    if new.cantidad > v_disp then
      raise exception 'No hay suficiente material: disponible %, pides %. Registra antes la recepción o el traspaso.', v_disp, new.cantidad;
    end if;
  end if;
  return new;
end $$;

-- Cada traspaso tiene su salida y su entrada, misma cantidad y mismo material (se revisa al confirmar).
create or replace function validar_traspaso() returns trigger language plpgsql set search_path = public as $$
declare v_n int; v_ok int;
begin
  if new.traspaso_id is null then return null; end if;
  select count(*), count(*) filter (where tipo = 'traspaso_salida') into v_n, v_ok
    from movimientos_inventario where traspaso_id = new.traspaso_id and cancelado_en is null;
  if v_n not in (0, 2) or (v_n = 2 and v_ok <> 1) or (select count(distinct (material_id, cantidad, proyecto_id))
       from movimientos_inventario where traspaso_id = new.traspaso_id and cancelado_en is null) > 1 then
    raise exception 'Un traspaso necesita una salida y una entrada del mismo material y cantidad.';
  end if;
  return null;
end $$;

-- Traspaso en un solo paso: sale de un local y entra a otro. No es compra ni consumo.
create or replace function registrar_traspaso(p_proyecto uuid, p_material uuid, p_de uuid, p_a uuid,
                                              p_cantidad numeric, p_motivo text default null) returns uuid
language plpgsql set search_path = public as $$
declare v_id uuid := gen_random_uuid(); v_emp uuid;
begin
  if p_de is not distinct from p_a then raise exception 'El traspaso debe ser entre lugares distintos.'; end if;
  select empresa_id into v_emp from proyectos where id = p_proyecto;
  insert into movimientos_inventario (empresa_id, proyecto_id, material_id, local_id, tipo, cantidad, traspaso_id, motivo)
  values (v_emp, p_proyecto, p_material, p_de, 'traspaso_salida', p_cantidad, v_id, p_motivo),
         (v_emp, p_proyecto, p_material, p_a, 'traspaso_entrada', p_cantidad, v_id, p_motivo);
  return v_id;
end $$;

-- Recepción: local del mismo proyecto; una devolución no puede superar lo recibido neto de ese renglón.
create or replace function validar_recepcion() returns trigger language plpgsql set search_path = public as $$
declare v_neto numeric; v_proy uuid; v_estado text;
begin
  select c.proyecto_id, c.estado into v_proy, v_estado
    from compra_lineas cl join compras c on c.id = cl.compra_id where cl.id = new.compra_linea_id;
  if v_estado = 'cancelada' then raise exception 'La compra está cancelada.'; end if;
  if new.local_id is not null and not exists (select 1 from locales where id = new.local_id and proyecto_id = v_proy) then
    raise exception 'El local no es de este proyecto.';
  end if;
  if new.tipo = 'devolucion' then
    select coalesce(sum(case when tipo = 'recepcion' then cantidad else -cantidad end), 0) into v_neto
      from recepciones where compra_linea_id = new.compra_linea_id and cancelado_en is null;
    if new.cantidad > v_neto then
      raise exception 'No puedes devolver % si solo has recibido % de este renglón.', new.cantidad, v_neto;
    end if;
  end if;
  return new;
end $$;

-- Pago: si va a una compra, debe ser del mismo proyecto.
create or replace function validar_pago() returns trigger language plpgsql set search_path = public as $$
begin
  if new.compra_id is not null and not exists (select 1 from compras where id = new.compra_id and proyecto_id = new.proyecto_id) then
    raise exception 'La compra no es de este proyecto.';
  end if;
  return new;
end $$;

-- Compra: no se cancela si ya tiene recepciones o pagos vigentes; no se cambia de proyecto.
create or replace function validar_compra() returns trigger language plpgsql set search_path = public as $$
begin
  if new.proyecto_id <> old.proyecto_id then raise exception 'Una compra no cambia de proyecto.'; end if;
  if old.estado = 'cancelada' then raise exception 'La compra ya está cancelada.'; end if;
  if new.estado = 'cancelada' and (
       exists (select 1 from pagos where compra_id = new.id and cancelado_en is null)
    or exists (select 1 from recepciones r join compra_lineas cl on cl.id = r.compra_linea_id
                where cl.compra_id = new.id and r.cancelado_en is null)) then
    raise exception 'Cancela primero sus pagos y recepciones (con motivo).';
  end if;
  return new;
end $$;

-- Renglones: solo se editan con la compra abierta; local y partida del mismo proyecto.
create or replace function validar_compra_linea() returns trigger language plpgsql set search_path = public as $$
declare v_proy uuid; v_estado text;
begin
  select proyecto_id, estado into v_proy, v_estado from compras where id = new.compra_id;
  if v_estado <> 'abierta' and (tg_op = 'INSERT' or (to_jsonb(new) - 'cancelado_en' - 'motivo_cancelacion') <> (to_jsonb(old) - 'cancelado_en' - 'motivo_cancelacion')) then
    raise exception 'La compra está %: no se editan sus renglones.', v_estado;
  end if;
  if tg_op = 'UPDATE' and new.compra_id <> old.compra_id then raise exception 'Un renglón no cambia de compra.'; end if;
  if new.local_id is not null and not exists (select 1 from locales where id = new.local_id and proyecto_id = v_proy) then
    raise exception 'El local no es de este proyecto.';
  end if;
  if new.partida_id is not null and not exists (
       select 1 from partidas pa join presupuestos pr on pr.id = pa.presupuesto_id where pa.id = new.partida_id and pr.proyecto_id = v_proy) then
    raise exception 'La partida no es de este proyecto.';
  end if;
  if tg_op = 'UPDATE' and new.cancelado_en is not null and old.cancelado_en is null
     and exists (select 1 from recepciones where compra_linea_id = new.id and cancelado_en is null) then
    raise exception 'Cancela primero las recepciones de este renglón.';
  end if;
  return new;
end $$;

-- ───────────────────────── Disparadores ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['empresas', 'empresa_miembros', 'proyectos', 'locales', 'presupuestos', 'partidas', 'cambios',
                           'proveedores', 'materiales', 'compras', 'compra_lineas', 'recepciones', 'documentos', 'pagos',
                           'movimientos_inventario', 'importaciones'] loop
    execute format('drop trigger if exists t_historial on %I', t);
    execute format('create trigger t_historial after insert or update or delete on %I for each row execute function registrar_historial()', t);
    -- Las partidas de un borrador sí se pueden quitar; todo lo demás no se borra.
    if t <> 'partidas' then
      execute format('drop trigger if exists t_sin_borrar on %I', t);
      execute format('create trigger t_sin_borrar before delete on %I for each row execute function impedir_borrado()', t);
    end if;
  end loop;
  foreach t in array array['recepciones', 'documentos', 'pagos', 'movimientos_inventario'] loop
    execute format('drop trigger if exists t_solo_cancelar on %I', t);
    execute format('create trigger t_solo_cancelar before update on %I for each row execute function solo_cancelar()', t);
  end loop;
end $$;

drop trigger if exists t_historial_sin_cambios on historial;
create trigger t_historial_sin_cambios before update or delete on historial for each row execute function impedir_borrado();

drop trigger if exists t_empresa_dueno on empresas;
create trigger t_empresa_dueno after insert on empresas for each row execute function empresa_nueva_dueno();
drop trigger if exists t_partidas_borrador on partidas;
create trigger t_partidas_borrador before insert or update or delete on partidas for each row execute function partidas_solo_en_borrador();
drop trigger if exists t_presupuestos_estados on presupuestos;
create trigger t_presupuestos_estados before insert or update on presupuestos for each row execute function presupuestos_estados();
drop trigger if exists t_cambios_estados on cambios;
create trigger t_cambios_estados before update on cambios for each row execute function cambios_estados();
drop trigger if exists t_validar_movimiento on movimientos_inventario;
create trigger t_validar_movimiento before insert on movimientos_inventario for each row execute function validar_movimiento();
drop trigger if exists t_validar_traspaso on movimientos_inventario;
create constraint trigger t_validar_traspaso after insert or update on movimientos_inventario
  deferrable initially deferred for each row execute function validar_traspaso();
drop trigger if exists t_validar_recepcion on recepciones;
create trigger t_validar_recepcion before insert on recepciones for each row execute function validar_recepcion();
drop trigger if exists t_validar_pago on pagos;
create trigger t_validar_pago before insert on pagos for each row execute function validar_pago();
drop trigger if exists t_validar_compra on compras;
create trigger t_validar_compra before update on compras for each row execute function validar_compra();
drop trigger if exists t_validar_compra_linea on compra_lineas;
create trigger t_validar_compra_linea before insert or update on compra_lineas for each row execute function validar_compra_linea();

-- ───────────────────────── Seguridad por empresa (RLS) ─────────────────────────

do $$
declare t text;
begin
  foreach t in array array['empresas', 'empresa_miembros', 'proyectos', 'locales', 'presupuestos', 'partidas', 'cambios',
                           'proveedores', 'materiales', 'compras', 'compra_lineas', 'recepciones', 'documentos', 'pagos',
                           'movimientos_inventario', 'importaciones', 'historial'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select on %I to authenticated', t);
    execute format('drop policy if exists p_ver on %I', t);
    execute format('drop policy if exists p_crear on %I', t);
    execute format('drop policy if exists p_cambiar on %I', t);
    execute format('drop policy if exists p_quitar on %I', t);
  end loop;
end $$;

create policy p_ver on empresas for select to authenticated using (es_miembro(id));
create policy p_crear on empresas for insert to authenticated with check (auth.uid() is not null);
create policy p_cambiar on empresas for update to authenticated using (puede_administrar(id)) with check (puede_administrar(id));
grant insert, update on empresas to authenticated;

create policy p_ver on empresa_miembros for select to authenticated using (es_miembro(empresa_id));
create policy p_crear on empresa_miembros for insert to authenticated with check (puede_administrar(empresa_id));
create policy p_cambiar on empresa_miembros for update to authenticated using (puede_administrar(empresa_id)) with check (puede_administrar(empresa_id));
grant insert, update on empresa_miembros to authenticated;

create policy p_ver on historial for select to authenticated using (es_miembro(empresa_id));

do $$
declare t text;
begin
  foreach t in array array['proyectos', 'locales', 'presupuestos', 'partidas', 'cambios', 'proveedores', 'materiales',
                           'compras', 'compra_lineas', 'recepciones', 'documentos', 'pagos', 'movimientos_inventario', 'importaciones'] loop
    execute format('create policy p_ver on %I for select to authenticated using (es_miembro(empresa_id))', t);
    execute format('create policy p_crear on %I for insert to authenticated with check (puede_escribir(empresa_id))', t);
    execute format('create policy p_cambiar on %I for update to authenticated using (puede_escribir(empresa_id)) with check (puede_escribir(empresa_id))', t);
    execute format('grant insert, update on %I to authenticated', t);
  end loop;
end $$;

-- Solo las partidas de un borrador se pueden quitar (el disparador lo revisa).
create policy p_quitar on partidas for delete to authenticated using (puede_escribir(empresa_id));
grant delete on partidas to authenticated;

grant select on v_compras_resumen, v_existencias, v_proyecto_finanzas to authenticated;
revoke all on v_compras_resumen, v_existencias, v_proyecto_finanzas from anon;
grant execute on function aprobar_presupuesto(uuid), nueva_version_presupuesto(uuid, text),
  registrar_traspaso(uuid, uuid, uuid, uuid, numeric, text), existencia(uuid, uuid, uuid) to authenticated;
revoke execute on function aprobar_presupuesto(uuid), nueva_version_presupuesto(uuid, text),
  registrar_traspaso(uuid, uuid, uuid, uuid, numeric, text), existencia(uuid, uuid, uuid) from anon, public;

commit;
