-- Los sueldos (pagos a personal) cuentan en el costo por concepto y en el total del proyecto.
alter table pagos_mano_obra add column if not exists concepto_id uuid references conceptos_obra(id);

create or replace view v_costo_concepto as
 WITH comp0 AS (
         SELECT c.proyecto_id, cl.concepto_id,
            sum(round((cl.importe * CASE WHEN c.precios_incluyen_iva THEN 1::numeric ELSE 1::numeric + c.tasa_iva END), 2)) AS costo
           FROM compra_lineas cl JOIN compras c ON c.id = cl.compra_id
          WHERE cl.cancelado_en IS NULL AND c.estado <> 'cancelada'::text
          GROUP BY c.proyecto_id, cl.concepto_id
        ), mo AS (
         SELECT k.proyecto_id, pm.concepto_id, sum(pm.monto) AS costo
           FROM pagos_mano_obra pm JOIN contratos_mano_obra k ON k.id = pm.contrato_id
          WHERE pm.cancelado_en IS NULL
          GROUP BY k.proyecto_id, pm.concepto_id
        ), comp AS (
         SELECT x.proyecto_id, x.concepto_id, sum(x.costo) AS costo
           FROM (SELECT * FROM comp0 UNION ALL SELECT * FROM mo) x
          GROUP BY x.proyecto_id, x.concepto_id
        ), pres AS (
         SELECT pr_1.proyecto_id, pa.concepto_id, sum(pa.importe) AS presupuesto
           FROM partidas pa JOIN presupuestos pr_1 ON pr_1.id = pa.presupuesto_id
          WHERE pr_1.estado = 'base'::text
          GROUP BY pr_1.proyecto_id, pa.concepto_id
        ), llaves AS (
         SELECT conceptos_obra.proyecto_id, conceptos_obra.id AS concepto_id FROM conceptos_obra WHERE conceptos_obra.archivado_en IS NULL
        UNION SELECT comp.proyecto_id, comp.concepto_id FROM comp
        UNION SELECT pres.proyecto_id, pres.concepto_id FROM pres
        )
 SELECT p.id AS proyecto_id, p.empresa_id, k.concepto_id,
    COALESCE(co.nombre, 'Sin concepto'::text) AS concepto,
    COALESCE(co.etapa, 'sin_etapa'::text) AS etapa,
    COALESCE(co.orden, 99) AS orden,
    COALESCE(pr.presupuesto, 0::numeric) AS presupuesto,
    COALESCE(cm.costo, 0::numeric) AS costo,
        CASE WHEN p.m2_construccion > 0::numeric THEN round(COALESCE(cm.costo, 0::numeric) / p.m2_construccion, 2) ELSE NULL::numeric END AS costo_m2,
        CASE WHEN p.m2_construccion > 0::numeric THEN round(COALESCE(pr.presupuesto, 0::numeric) / p.m2_construccion, 2) ELSE NULL::numeric END AS presupuesto_m2
   FROM llaves k
     JOIN proyectos p ON p.id = k.proyecto_id
     LEFT JOIN conceptos_obra co ON co.id = k.concepto_id
     LEFT JOIN comp cm ON cm.proyecto_id = k.proyecto_id AND NOT cm.concepto_id IS DISTINCT FROM k.concepto_id
     LEFT JOIN pres pr ON pr.proyecto_id = k.proyecto_id AND NOT pr.concepto_id IS DISTINCT FROM k.concepto_id;
