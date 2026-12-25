import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Aplicando restricciones SQL, secuencias y vistas analíticas...');

  // 1. Constraints en order_note_items
  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_order_item_quantity_positive') THEN
        ALTER TABLE "order_note_items" ADD CONSTRAINT "chk_order_item_quantity_positive" CHECK ("quantity" > 0);
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_order_item_prices_non_negative') THEN
        ALTER TABLE "order_note_items" ADD CONSTRAINT "chk_order_item_prices_non_negative" CHECK ("unit_price" >= 0.00 AND "reference_unit_price" >= 0.00 AND "line_total" >= 0.00);
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_bonificado_zero_price') THEN
        ALTER TABLE "order_note_items" ADD CONSTRAINT "chk_bonificado_zero_price" CHECK (
          ("es_bonificado" = true AND "unit_price" = 0.00 AND "line_total" = 0.00)
          OR
          ("es_bonificado" = false AND "line_total" = ROUND("quantity" * "unit_price", 2))
        );
      END IF;
    END $$;
  `);

  // 2. Constraints en order_notes
  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_order_amounts_consistency') THEN
        ALTER TABLE "order_notes" ADD CONSTRAINT "chk_order_amounts_consistency" CHECK (
          "subtotal_gross" >= 0.00
          AND "vat_rate" >= 0.00
          AND "vat_amount" >= 0.00
          AND "total_amount" >= 0.00
          AND "paid_amount" >= 0.00
          AND "paid_amount" <= "total_amount"
          AND "pending_amount" = ("total_amount" - "paid_amount")
        );
      END IF;
    END $$;
  `);

  // 3. Constraints en payments
  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payment_amount_positive') THEN
        ALTER TABLE "payments" ADD CONSTRAINT "chk_payment_amount_positive" CHECK ("amount" > 0.00);
      END IF;
    END $$;
  `);

  // 4. Constraints en ledger_entries
  await prisma.$executeRawUnsafe(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_ledger_debit_or_credit') THEN
        ALTER TABLE "ledger_entries" ADD CONSTRAINT "chk_ledger_debit_or_credit" CHECK (
          "debit" >= 0.00 AND "credit" >= 0.00
          AND NOT ("debit" > 0.00 AND "credit" > 0.00)
        );
      END IF;
    END $$;
  `);

  // 5. Secuencias de documentos iniciales
  await prisma.$executeRawUnsafe(`
    INSERT INTO "document_sequences" ("doc_type", "prefix", "last_value", "updated_at")
    VALUES
      ('ALBARAN', 'ALB-0001-', 0, NOW()),
      ('RECIBO',  'REC-0001-', 0, NOW())
    ON CONFLICT ("doc_type") DO NOTHING;
  `);

  // 6. Vista: Auditoría de Cuentas Corrientes (Ledger vs Cached Balance)
  await prisma.$executeRawUnsafe(`DROP VIEW IF EXISTS "vw_customer_ledger_balances" CASCADE;`);
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE VIEW "vw_customer_ledger_balances" AS
    SELECT
      c."id" AS customer_id,
      c."code" AS customer_code,
      c."business_name",
      c."current_balance" AS cached_balance,
      COALESCE(SUM(le."debit"), 0.00) AS total_debits,
      COALESCE(SUM(le."credit"), 0.00) AS total_credits,
      COALESCE(SUM(le."debit") - SUM(le."credit"), 0.00) AS calculated_ledger_balance,
      (c."current_balance" - COALESCE(SUM(le."debit") - SUM(le."credit"), 0.00)) AS discrepancy
    FROM "customers" c
    LEFT JOIN "ledger_entries" le ON le."customer_id" = c."id"
    GROUP BY c."id", c."code", c."business_name", c."current_balance";
  `);

  // 7. Vista: Reporte Gerencial Ventas vs Bonificaciones (3+3 y Regalos) con soporte para productos no catalogados
  await prisma.$executeRawUnsafe(`DROP VIEW IF EXISTS "vw_sales_vs_bonifications_by_product" CASCADE;`);
  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE VIEW "vw_sales_vs_bonifications_by_product" AS
    SELECT
      COALESCE(p."id", oi."product_id") AS product_id,
      COALESCE(p."sku", oi."product_sku_snapshot") AS sku,
      COALESCE(p."name", oi."product_name_snapshot") AS product_name,
      COALESCE(p."category", 'General') AS category,
      DATE_TRUNC('month', o."created_offline_at") AS period_month,
      COALESCE(SUM(CASE WHEN oi."es_bonificado" = false THEN oi."quantity" ELSE 0 END), 0)::integer AS units_sold,
      COALESCE(SUM(CASE WHEN oi."es_bonificado" = true  THEN oi."quantity" ELSE 0 END), 0)::integer AS units_bonified,
      COALESCE(SUM(oi."quantity"), 0)::integer AS total_units_delivered,
      COALESCE(SUM(CASE WHEN oi."es_bonificado" = false THEN oi."line_total" ELSE 0.00 END), 0.00)::numeric(12,2) AS revenue_collected_billed,
      COALESCE(SUM(CASE WHEN oi."es_bonificado" = true  THEN (oi."quantity" * oi."reference_unit_price") ELSE 0.00 END), 0.00)::numeric(12,2) AS bonified_reference_cost,
      CASE
        WHEN COALESCE(SUM(oi."quantity"), 0) > 0 THEN
          ROUND((SUM(CASE WHEN oi."es_bonificado" = true THEN oi."quantity" ELSE 0 END)::numeric / SUM(oi."quantity")::numeric) * 100, 2)
        ELSE 0.00
      END::numeric(5,2) AS bonification_unit_percentage
    FROM "order_note_items" oi
    JOIN "order_notes" o ON o."id" = oi."order_note_id"
    LEFT JOIN "products" p ON p."id" = oi."product_id"
    WHERE o."status" = 'CONFIRMED'
    GROUP BY COALESCE(p."id", oi."product_id"), COALESCE(p."sku", oi."product_sku_snapshot"), COALESCE(p."name", oi."product_name_snapshot"), COALESCE(p."category", 'General'), DATE_TRUNC('month', o."created_offline_at");
  `);

  console.log('Restricciones SQL y vistas analíticas aplicadas con éxito.');
}

main()
  .catch((e) => {
    console.error('Error aplicando restricciones y vistas:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
