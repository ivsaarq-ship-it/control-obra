#!/bin/bash
# Corre las pruebas en un Postgres local limpio. Uso: PGHOST=... PGPORT=... bash v2/pruebas/correr.sh
set -e
cd "$(dirname "$0")/.."
psql -U postgres -qAt -c "drop database if exists co_prueba" -c "create database co_prueba"
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/entorno.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f sql/001_base.sql
psql -U postgres -d co_prueba -q -v ON_ERROR_STOP=1 -f pruebas/pruebas.sql
