# Decisiones · Control de Obra

2026-11-29 — Empezar desde cero. Sergio: «Si es necesario empezar desde cero, empezamos desde cero. No hemos metido datos importantes, pero sí necesito que quede bien desde el principio.» Queda: se reconstruye (v2) al lado de la v1, sin borrar la v1. Interpretación: los datos cargados en v1 no son importantes (por confirmar antes de retirar la v1).

2026-11-29 — Alcance. Sergio: «quiero conocer la inversión completa desde el terreno, cuánto cuesta cada concepto y local, qué materiales compré, recibí, usé y me quedan.» Queda: núcleo = presupuesto base congelado, compras/recepciones/pagos ligados, inventario por movimientos, inversión sin doble conteo. Confirmada.

2026-11-29 — Instrucción maestra recibida (reglas A–G, orden de implementación y pruebas mínimas). Queda como especificación de la v2.

2026-11-29 — Recomendación de Claude, aplicada: misma tecnología (web + Supabase); tablas nuevas en el mismo proyecto de Supabase (el plan gratuito limita proyectos). Motivo: no cambia lo que ya conoces y la v1 sigue intacta.

2026-11-29 — Boceto aprobado. Sergio: «si, y dejar el acceso con voz calendario de obra ver caja chica y grande prestamos a trabajadores y proveedores anticipos etc». Queda: se empieza por Compra rápida; también entran voz (solo borrador), calendario de obra, caja chica y grande, préstamos a trabajadores y anticipos a proveedores. Interpretación: confirmada.

2026-11-29 — Costo por m², no por local. Sergio: «no importa cuánto te costó cada local, porque a fin de cuentas es un costo general... Lo importante es costo por metro cuadrado de construcción.» Queda: el tablero muestra pagado, comprometido y presupuesto por m² de construcción del proyecto; se quitan los locales de las pantallas (la base los conserva por si se necesitan). Confirmada.

2026-11-29 — Costo por concepto y por etapa. Sergio: «saber cuánto nos salió de concreto, de castillos, de dalas, de muro, de enjarre, de pintura, todos los conceptos... cuánto de metro cuadrado en obra gris, en obra negra, en obra blanca, terminado». Queda: cada renglón de compra lleva concepto; los conceptos se agrupan en obra negra, gris, blanca, terminado y otros; el tablero muestra costo y costo por m² por etapa y por concepto. Conceptos de inicio propuestos por Claude, editables. Confirmada.

2026-12-22 — Rediseño de la app desde el principio. Sergio: «Vamos a modificar toda la app, está siendo muy difícil y tediosa de utilizar… que sea tan dinámica y fácil de usar como lo hago cuando te dicto a ti… Armamos de nuevo desde el principio antes de publicar.» Queda: el encabezado se conserva; cada aviso de «Requiere tu atención» se abre, explica y se edita ahí; el catálogo de conceptos del Excel es el centro (presupuesto, gasto, avance, notas, fotos y proveedores por concepto) y, si no hay Excel, se arma con lo gastado; lo demás queda «en naranja» para revisar qué se queda, se cambia o se quita. No se publica nada hasta que Sergio apruebe el boceto. Interpretación: por confirmar con sus respuestas en el boceto.

2026-12-22 — Una pantalla por obra, tipo Excel. Sergio: «que sea un apartado por obra, que ahí se pueda desglosar todos los gastos que se están metiendo, que sea como un Excel como el que te subí» y «que me puedas mandar en cada sección… el desglose de cada apartado… y uno de mandar en general». Queda (en boceto): hoja por obra con conceptos que se agregan al vuelo, renglón para escribir el gasto, fecha y hora automáticas, dictado, foto del ticket que se lee sola, y botón Mandar por concepto y por obra con Excel. Por confirmar con el boceto.

2026-12-21 — Plan de rediseño aprobado; sin precio de venta. Sergio: «precio de venta de Cali a veces no lo tenemos… vamos basando en lo que va saliendo y puede haber improvisos. Entonces déjalo así… lo que sale en el presupuesto más lo que se agregue». Queda: presupuesto = Excel + extras aprobados; no se pide precio de venta. Confirmada.

2026-12-21 — Extras con estatus «Cobrado». Sergio: «permiso para agregar cobrado adelante». Queda: migración 026 aplicada en la base. Confirmada.

2026-12-21 — Una sola sesión para esta app. Sergio: «archívalas… que nomás pueda trabajar yo desde control obra 2» y «primero rescata todo lo que necesites para que no vayamos a perder información». Queda: rescatadas y archivadas las sesiones de Control de Obra; las de otras apps siguen abiertas. Confirmada.

2026-12-21 — Dirección de prueba para la interfaz nueva. Sergio: «Sí, publica la prueba y síguele con el Tablero». Queda: la interfaz nueva se publica en `/v3/`, con los mismos datos; la app actual (`/v2/`) no se toca hasta que él diga cambiarse. Confirmada.
