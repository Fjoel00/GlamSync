import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async getSalesVsBonifications(from?: string, to?: string) {
    let whereClause = `WHERE o.status = 'CONFIRMED'`;
    if (from) {
      const fromDate = new Date(from);
      if (!isNaN(fromDate.getTime())) {
        whereClause += ` AND o.created_offline_at >= '${fromDate.toISOString()}'::timestamptz`;
      }
    }
    if (to) {
      const toDate = new Date(to);
      if (!isNaN(toDate.getTime())) {
        whereClause += ` AND o.created_offline_at <= '${toDate.toISOString()}'::timestamptz`;
      }
    }

    const rows = await this.prisma.$queryRawUnsafe<any[]>(`
      SELECT
        COALESCE(p.id, oi.product_id) AS product_id,
        COALESCE(p.sku, oi.product_sku_snapshot) AS sku,
        COALESCE(p.name, oi.product_name_snapshot) AS product_name,
        COALESCE(p.category, 'General') AS category,
        DATE_TRUNC('month', o.created_offline_at) AS period_month,
        COALESCE(SUM(CASE WHEN oi.es_bonificado = false THEN oi.quantity ELSE 0 END), 0)::integer AS units_sold,
        COALESCE(SUM(CASE WHEN oi.es_bonificado = true THEN oi.quantity ELSE 0 END), 0)::integer AS units_bonified,
        COALESCE(SUM(oi.quantity), 0)::integer AS total_units_delivered,
        COALESCE(SUM(CASE WHEN oi.es_bonificado = false THEN oi.line_total ELSE 0.00 END), 0.00)::numeric(12,2) AS revenue_collected_billed,
        COALESCE(SUM(CASE WHEN oi.es_bonificado = true THEN (oi.quantity * oi.reference_unit_price) ELSE 0.00 END), 0.00)::numeric(12,2) AS bonified_reference_cost,
        CASE
          WHEN COALESCE(SUM(oi.quantity), 0) > 0 THEN
            ROUND((SUM(CASE WHEN oi.es_bonificado = true THEN oi.quantity ELSE 0 END)::numeric / SUM(oi.quantity)::numeric) * 100, 2)
          ELSE 0.00
        END::numeric(5,2) AS bonification_unit_percentage
      FROM order_note_items oi
      JOIN order_notes o ON o.id = oi.order_note_id
      LEFT JOIN products p ON p.id = oi.product_id
      ${whereClause}
      GROUP BY COALESCE(p.id, oi.product_id), COALESCE(p.sku, oi.product_sku_snapshot), COALESCE(p.name, oi.product_name_snapshot), COALESCE(p.category, 'General'), DATE_TRUNC('month', o.created_offline_at)
      ORDER BY revenue_collected_billed DESC, units_sold DESC;
    `);

    let totalUnitsSold = 0;
    let totalUnitsBonified = 0;
    let totalRevenue = 0;
    let totalBonifiedCost = 0;

    for (const r of rows) {
      totalUnitsSold += Number(r.units_sold || 0);
      totalUnitsBonified += Number(r.units_bonified || 0);
      totalRevenue += Number(r.revenue_collected_billed || 0);
      totalBonifiedCost += Number(r.bonified_reference_cost || 0);
    }

    const totalDelivered = totalUnitsSold + totalUnitsBonified;
    const globalBonifPercentage = totalDelivered > 0 ? ((totalUnitsBonified / totalDelivered) * 100).toFixed(2) : '0.00';

    return {
      kpis: {
        totalUnitsSold,
        totalUnitsBonified,
        totalUnitsDelivered: totalDelivered,
        bonificationUnitPercentage: `${globalBonifPercentage}%`,
        totalRevenueCollected: totalRevenue.toFixed(2),
        totalBonifiedReferenceCost: totalBonifiedCost.toFixed(2),
      },
      details: rows.map((r) => ({
        productId: r.product_id,
        sku: r.sku,
        productName: r.product_name,
        category: r.category,
        periodMonth: r.period_month,
        unitsSold: Number(r.units_sold),
        unitsBonified: Number(r.units_bonified),
        totalUnitsDelivered: Number(r.total_units_delivered),
        revenueCollectedBilled: Number(r.revenue_collected_billed).toFixed(2),
        bonifiedReferenceCost: Number(r.bonified_reference_cost).toFixed(2),
        bonificationUnitPercentage: `${Number(r.bonification_unit_percentage).toFixed(2)}%`,
      })),
    };
  }
}
