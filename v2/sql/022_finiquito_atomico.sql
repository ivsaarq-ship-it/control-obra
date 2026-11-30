-- 022 (PROPUESTA, no aplicada): registrar el pago de finiquito y cerrar el contrato en una sola operación.
-- Hoy la app hace dos pasos (insertar pago, luego marcar finiquitado). Esta función los junta; si algo falla, no queda nada a medias.
-- Respeta RLS: usa security invoker y exige puede_escribir de la empresa del contrato. Repetible.
create or replace function registrar_finiquito(p_contrato uuid, p_caja uuid, p_monto numeric, p_proyecto uuid, p_id uuid default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid := coalesce(p_id, gen_random_uuid()); v_emp uuid; v_proy uuid; v_fin boolean;
begin
  if exists (select 1 from pagos_mano_obra where id = v_id) then return v_id; end if;   -- reintento: no duplica
  select empresa_id, proyecto_id, finiquitado into v_emp, v_proy, v_fin from contratos_mano_obra where id = p_contrato and archivado_en is null for update;
  if v_emp is null then raise exception 'Contrato no encontrado.'; end if;
  if not puede_escribir(v_emp) then raise exception 'Sin permiso.'; end if;
  if v_proy <> p_proyecto then raise exception 'El contrato no es de este proyecto.'; end if;
  if v_fin then raise exception 'Este contrato ya está finiquitado.'; end if;
  if p_monto is null or p_monto <= 0 then raise exception 'El monto debe ser mayor a 0.'; end if;
  insert into pagos_mano_obra (id, empresa_id, contrato_id, caja_id, tipo, monto) values (v_id, v_emp, p_contrato, p_caja, 'finiquito', p_monto);
  update contratos_mano_obra set finiquitado = true where id = p_contrato;
  return v_id;
end $$;
revoke execute on function registrar_finiquito(uuid, uuid, numeric, uuid, uuid) from anon, public;
grant execute on function registrar_finiquito(uuid, uuid, numeric, uuid, uuid) to authenticated;
