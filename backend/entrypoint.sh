#!/bin/sh
set -e

echo "=== AlmeriaBeauty Backend Iniciando ==="
echo "1. Sincronizando esquema de base de datos con Prisma..."
npx prisma db push --skip-generate

echo "2. Aplicando restricciones SQL CHECK, secuencias y vistas analíticas..."
npx ts-node prisma/seed-migration.ts || true

if [ "${LOAD_DEMO_DATA:-false}" = "true" ]; then
  echo "3. Cargando datos de demostración (LOAD_DEMO_DATA=true)..."
  npx ts-node prisma/seed.ts
else
  echo "3. Datos de demostración desactivados."
fi

echo "4. Verificando directorio de almacenamiento de comprobantes PDF..."
mkdir -p "${PDF_STORAGE_PATH:-/app/storage/pdfs}"

echo "5. Iniciando servidor NestJS..."
if [ -f "dist/main.js" ]; then
  exec node dist/main.js
elif [ -f "dist/src/main.js" ]; then
  exec node dist/src/main.js
else
  echo "Compilado no encontrado, iniciando con ts-node..."
  exec npx ts-node src/main.ts
fi
