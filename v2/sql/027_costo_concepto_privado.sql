-- La lista de costos por concepto respeta los permisos de quien la lee, como las demás vistas.
-- La migración 023 la rehízo sin esta opción; la prueba 003 (empresa B no ve a la A) lo detecta.
alter view v_costo_concepto set (security_invoker = true);
