#!/bin/bash
# Corre todas las pruebas en un Postgres local limpio. Uso: PGHOST=... PGPORT=... bash v2/pruebas/correr.sh
set -e
cd "$(dirname "$0")/.."
psql -U postgres -qAt -c "drop database if exists co_prueba" -c "create database co_prueba"
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/entorno.sql
for f in sql/0*.sql; do psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f "$f"; done
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_002.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_003.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_004.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_005.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_006.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_007.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_008.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_009.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_012.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_013.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_017.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_026.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas_028.sql
# Correr las migraciones otra vez no debe romper nada.
for f in sql/0*.sql; do psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f "$f"; done
echo "MIGRACIONES REPETIBLES OK"
