#!/usr/bin/env bash
set -eu

# Evita cualquier conexión a PostgreSQL o ejecución real de scripts del proyecto.
export PATH="$(cd "$(dirname "$0")/fixtures" && pwd):$PATH"

entrypoint="$(dirname "$0")/../entrypoint.sh"

default_output=$(unset LOAD_DEMO_DATA; PDF_STORAGE_PATH=. bash "$entrypoint")
case "$default_output" in
  *'MOCK npx ts-node prisma/seed.ts'*) echo 'ERROR: se cargaron datos demo por defecto' >&2; exit 1 ;;
esac

demo_output=$(LOAD_DEMO_DATA=true PDF_STORAGE_PATH=. bash "$entrypoint")
case "$demo_output" in
  *'MOCK npx ts-node prisma/seed.ts'*) ;;
  *) echo 'ERROR: no se cargaron datos demo al habilitarlos' >&2; exit 1 ;;
esac

if LOAD_DEMO_DATA=true MOCK_FAIL_SEED=true PDF_STORAGE_PATH=. bash "$entrypoint" >/dev/null 2>&1; then
  echo 'ERROR: el arranque ignoró un fallo de carga demo' >&2
  exit 1
fi

echo 'OK: carga demo desactivada por defecto, activación explícita y manejo de errores'
