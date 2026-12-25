/**
 * Importador de costes de proveedor hacia `product_cost_offers` (exclusivo ADMIN).
 * Acepta CSV de candidatos generados (como `ing-2026-candidatos.csv`, separados por `;`)
 * y solo carga filas con SKU canónico confirmado y coste numérico positivo.
 *
 * Uso:
 *   npx ts-node scripts/import-supplier-costs.ts --csv ../datos-privados/tarifas/ing-2026-candidatos.csv --source "Tarifa ING Nov 2026" --dry-run
 */
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';
import Decimal from 'decimal.js';

const prisma = new PrismaClient();

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const csvIdx = args.indexOf('--csv');
  const sourceIdx = args.indexOf('--source');

  const csvPath = path.resolve(
    csvIdx >= 0 && args[csvIdx + 1]
      ? args[csvIdx + 1]
      : '../datos-privados/tarifas/ing-2026-candidatos.csv',
  );
  const sourceLabel =
    sourceIdx >= 0 && args[sourceIdx + 1] ? args[sourceIdx + 1] : path.basename(csvPath);

  if (!fs.existsSync(csvPath)) {
    throw new Error(`No se encontró el archivo de costes: ${csvPath}`);
  }

  const raw = fs.readFileSync(csvPath, 'utf-8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('El archivo CSV no contiene filas de datos.');
  }

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase());

  const skuCol = headers.findIndex((h) =>
    ['sku', 'sku_shopify_candidato', 'sku_coincidente'].includes(h),
  );
  const costCol = headers.findIndex((h) =>
    ['amount', 'coste', 'precio_importador', 'precio_distribuidor'].includes(h),
  );
  const stateCol = headers.findIndex((h) => h === 'estado');

  if (skuCol < 0 || costCol < 0) {
    throw new Error(
      `Columnas no reconocidas en ${csvPath}. Se requiere columna de SKU y de coste (detectadas: ${headers.join(', ')}).`,
    );
  }

  const candidates: Array<{ sku: string; amount: string; source: string }> = [];

  for (const line of lines.slice(1)) {
    const cols = line.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    const sku = (cols[skuCol] || '').trim().toUpperCase();
    const rawCost = (cols[costCol] || '').replace(',', '.');
    const state = stateCol >= 0 ? (cols[stateCol] || '').toLowerCase() : '';

    if (!sku) continue;
    if (stateCol >= 0 && state.includes('sin coincidencia')) continue;

    const num = Number(rawCost);
    if (!Number.isFinite(num) || num <= 0) continue;

    candidates.push({
      sku,
      amount: new Decimal(num).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2),
      source: sourceLabel,
    });
  }

  console.log(`Ofertas de coste con SKU confirmado detectadas en ${path.basename(csvPath)}: ${candidates.length}`);

  if (dryRun) {
    console.log('Muestra (primeras 5):', candidates.slice(0, 5));
    console.log('Modo --dry-run activo: no se realizaron cambios en PostgreSQL.');
    return;
  }

  let inserted = 0;
  let skipped = 0;

  for (const c of candidates) {
    const product = await prisma.product.findUnique({
      where: { sku: c.sku },
      select: { id: true },
    });

    const exists = await prisma.productCostOffer.findFirst({
      where: { sku: c.sku, source: c.source, amount: c.amount },
      select: { id: true },
    });
    if (exists) {
      skipped++;
      continue;
    }

    await prisma.productCostOffer.create({
      data: {
        sku: c.sku,
        productId: product?.id || null,
        amount: c.amount,
        source: c.source,
        vatIncluded: false,
      },
    });
    inserted++;
  }

  console.log(`Costes importados. Insertados: ${inserted}, Omitidos (ya existentes): ${skipped}.`);
}

main()
  .catch((err) => {
    console.error('Error importando costes:', err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
