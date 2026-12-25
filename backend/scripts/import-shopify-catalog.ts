/**
 * Importador ordenado e idempotente del catálogo maestro de AlmeriaBeauty (formato SKU Shopify: <MARCA3><PROD3><PRES3>).
 * - Mantiene el orden exacto de marca, línea, familia, variante, formato y código de barras.
 * - NUNCA pisa un basePrice > 0 ya configurado manualmente en GlamSync salvo que el JSON traiga precio real positivo.
 * - Desactiva marcas dadas de baja (como LISAP) sin borrar historial de pedidos.
 *
 * Uso:
 *   python ../scripts/export-shopify-catalog.py
 *   npx ts-node scripts/import-shopify-catalog.ts --file ../datos-privados/shopify-catalog-export.json --dry-run
 *   npx ts-node scripts/import-shopify-catalog.ts --file ../datos-privados/shopify-catalog-export.json
 */
import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

interface ExportedItem {
  sku: string;
  name: string;
  brand: string;
  brandCode?: string | null;
  line?: string | null;
  familyName?: string | null;
  category: string;
  variantLabel?: string | null;
  format?: string | null;
  barcode?: string | null;
  basePrice?: number | null;
  isActive: boolean;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const activeOnly = args.includes('--active-only');
  const fileIdx = args.indexOf('--file');
  const filePath = path.resolve(
    fileIdx >= 0 && args[fileIdx + 1]
      ? args[fileIdx + 1]
      : '../datos-privados/shopify-catalog-export.json',
  );

  if (!fs.existsSync(filePath)) {
    throw new Error(
      `No se encontró el archivo de exportación en ${filePath}. Ejecuta primero: python scripts/export-shopify-catalog.py`,
    );
  }

  const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  const allItems: ExportedItem[] = parsed.items || [];
  const items = activeOnly ? allItems.filter((i) => i.isActive) : allItems;

  const skuPattern = /^[A-Z]{3}\d{6}$/;
  const validFormatCount = items.filter((i) => skuPattern.test(i.sku)).length;
  const activeCount = items.filter((i) => i.isActive).length;
  const brands = new Set(items.filter((i) => i.isActive).map((i) => i.brand));

  console.log(`Catálogo Shopify listo para importar:`);
  console.log(`  - Presentaciones procesadas: ${items.length} (${activeCount} activas, ${items.length - activeCount} inactivas)`);
  console.log(`  - SKUs con formato canónico [AAA000000]: ${validFormatCount}/${items.length}`);
  console.log(`  - Marcas activas (${brands.size}): ${Array.from(brands).sort().join(', ')}`);

  if (dryRun) {
    console.log('Modo --dry-run activo: no se realizaron cambios en PostgreSQL.');
    return;
  }

  let created = 0;
  let updated = 0;

  for (const item of items) {
    if (!item.sku || !item.name) continue;

    const existing = await prisma.product.findUnique({
      where: { sku: item.sku },
      select: { id: true, basePrice: true },
    });

    if (existing) {
      await prisma.product.update({
        where: { sku: item.sku },
        data: {
          name: item.name,
          brand: item.brand,
          brandCode: item.brandCode || null,
          line: item.line || null,
          familyName: item.familyName || item.name,
          category: item.category,
          variantLabel: item.variantLabel || null,
          format: item.format || null,
          barcode: item.barcode || null,
          isActive: item.isActive,
          // Solo actualizar precio si viene positivo y el actual está en 0
          ...(item.basePrice && item.basePrice > 0 && Number(existing.basePrice) === 0
            ? { basePrice: item.basePrice }
            : {}),
        },
      });
      updated++;
    } else {
      await prisma.product.create({
        data: {
          sku: item.sku,
          name: item.name,
          brand: item.brand,
          brandCode: item.brandCode || null,
          line: item.line || null,
          familyName: item.familyName || item.name,
          category: item.category,
          variantLabel: item.variantLabel || null,
          format: item.format || null,
          barcode: item.barcode || null,
          basePrice: item.basePrice && item.basePrice > 0 ? item.basePrice : 0,
          isActive: item.isActive,
        },
      });
      created++;
    }
  }

  console.log(`Catálogo sincronizado correctamente. Creados: ${created}, Actualizados: ${updated}.`);
}

main()
  .catch((err) => {
    console.error('Error importando catálogo Shopify:', err.message);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
