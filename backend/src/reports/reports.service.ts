import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrderStatus } from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  private parseDateRange(from?: string, to?: string, month?: string) {
    if (month && /^\d{4}-\d{2}$/.test(month)) {
      const [y, m] = month.split('-').map((n) => parseInt(n, 10));
      return {
        startDate: new Date(Date.UTC(y, m - 1, 1, 0, 0, 0)),
        endDate: new Date(Date.UTC(y, m, 1, 0, 0, 0)),
        endExclusive: true,
      };
    }

    let startDate: Date | undefined;
    let endDate: Date | undefined;

    if (from) {
      const parsed = new Date(from.length === 10 ? `${from}T00:00:00.000Z` : from);
      if (!isNaN(parsed.getTime())) startDate = parsed;
    }
    if (to) {
      const parsed = new Date(to.length === 10 ? `${to}T23:59:59.999Z` : to);
      if (!isNaN(parsed.getTime())) endDate = parsed;
    }

    return { startDate, endDate, endExclusive: false };
  }

  /**
   * Reporte consolidado de negocio: ventas (Base + IVA), bonificaciones 3+3,
   * tendencia diaria, top productos, top clientes, salud de datos de clientes y
   * (solo para ADMIN) rentabilidad bruta real con costes de proveedor en servidor.
   */
  async getBusinessOverview(params: {
    from?: string;
    to?: string;
    month?: string;
    includeCostAnalytics: boolean;
  }) {
    const { startDate, endDate, endExclusive } = this.parseDateRange(
      params.from,
      params.to,
      params.month,
    );

    const createdAtFilter: any = {};
    if (startDate) createdAtFilter.gte = startDate;
    if (endDate) {
      if (endExclusive) createdAtFilter.lt = endDate;
      else createdAtFilter.lte = endDate;
    }

    const orderWhere: any =
      Object.keys(createdAtFilter).length > 0 ? { createdOfflineAt: createdAtFilter } : {};

    const [orders, customers, costOffers] = await Promise.all([
      this.prisma.orderNote.findMany({
        where: orderWhere,
        include: {
          customer: {
            select: { id: true, code: true, businessName: true, city: true },
          },
          items: {
            include: {
              product: { select: { id: true, sku: true, name: true, category: true, brand: true } },
            },
          },
        },
        orderBy: { createdOfflineAt: 'asc' },
      }),
      this.prisma.customer.findMany({
        where: { isActive: true },
        select: {
          id: true,
          code: true,
          businessName: true,
          email: true,
          phoneWhatsapp: true,
          taxId: true,
          address: true,
          currentBalance: true,
        },
      }),
      params.includeCostAnalytics
        ? this.prisma.productCostOffer.findMany({
            where: {
              OR: [{ validUntil: null }, { validUntil: { gte: new Date() } }],
            },
          })
        : Promise.resolve([]),
    ]);

    // Menor coste vigente por SKU (sin IVA para comparar contra Base Imponible)
    const bestCostBySku = new Map<string, { amount: Decimal; source: string }>();
    if (params.includeCostAnalytics) {
      for (const offer of costOffers) {
        const rawAmt = new Decimal(offer.amount.toString());
        const baseCost = offer.vatIncluded ? rawAmt.dividedBy(1.21) : rawAmt;
        const prev = bestCostBySku.get(offer.sku);
        if (!prev || baseCost.lessThan(prev.amount)) {
          bestCostBySku.set(offer.sku, { amount: baseCost, source: offer.source });
        }
      }
    }

    let activeOrdersCount = 0;
    let cancelledOrdersCount = 0;
    let totalBaseRevenue = new Decimal(0);
    let totalVatAmount = new Decimal(0);
    let totalWithVat = new Decimal(0);
    let totalPaid = new Decimal(0);
    let totalPending = new Decimal(0);
    let totalBonifiedValue = new Decimal(0);
    let totalUnitsSold = 0;
    let totalUnitsBonified = 0;

    // Rentabilidad (Admin)
    let knownCostRevenueBase = new Decimal(0);
    let totalEstimatedCost = new Decimal(0);
    let itemsWithCost = 0;
    let itemsMissingCost = 0;

    const dailyMap = new Map<
      string,
      { date: string; orders: number; baseRevenue: Decimal; totalWithVat: Decimal; bonifiedValue: Decimal }
    >();

    const productMap = new Map<
      string,
      {
        productId: string | null;
        sku: string;
        productName: string;
        brand: string;
        category: string;
        unitsSold: number;
        unitsBonified: number;
        baseRevenue: Decimal;
        bonifiedValue: Decimal;
        unitCost: Decimal | null;
        costSource: string | null;
        totalCost: Decimal | null;
      }
    >();

    const customerSalesMap = new Map<
      string,
      {
        customerId: string;
        code: string;
        businessName: string;
        city: string | null;
        ordersCount: number;
        baseRevenue: Decimal;
        totalWithVat: Decimal;
        bonifiedValue: Decimal;
      }
    >();

    for (const order of orders) {
      if (order.status === OrderStatus.CANCELLED) {
        cancelledOrdersCount++;
        continue;
      }

      activeOrdersCount++;
      const oBase = new Decimal(order.subtotalGross.toString());
      const oVat = new Decimal(order.vatAmount.toString());
      const oTotal = new Decimal(order.totalAmount.toString());
      const oPaid = new Decimal(order.paidAmount.toString());
      const oPending = new Decimal(order.pendingAmount.toString());
      const oBonif = new Decimal(order.totalBonifiedValue.toString());

      totalBaseRevenue = totalBaseRevenue.plus(oBase);
      totalVatAmount = totalVatAmount.plus(oVat);
      totalWithVat = totalWithVat.plus(oTotal);
      totalPaid = totalPaid.plus(oPaid);
      totalPending = totalPending.plus(oPending);
      totalBonifiedValue = totalBonifiedValue.plus(oBonif);

      const dayKey = order.createdOfflineAt.toISOString().slice(0, 10);
      const dayEntry = dailyMap.get(dayKey) || {
        date: dayKey,
        orders: 0,
        baseRevenue: new Decimal(0),
        totalWithVat: new Decimal(0),
        bonifiedValue: new Decimal(0),
      };
      dayEntry.orders += 1;
      dayEntry.baseRevenue = dayEntry.baseRevenue.plus(oBase);
      dayEntry.totalWithVat = dayEntry.totalWithVat.plus(oTotal);
      dayEntry.bonifiedValue = dayEntry.bonifiedValue.plus(oBonif);
      dailyMap.set(dayKey, dayEntry);

      const custEntry = customerSalesMap.get(order.customerId) || {
        customerId: order.customerId,
        code: order.customer.code,
        businessName: order.customer.businessName,
        city: order.customer.city,
        ordersCount: 0,
        baseRevenue: new Decimal(0),
        totalWithVat: new Decimal(0),
        bonifiedValue: new Decimal(0),
      };
      custEntry.ordersCount += 1;
      custEntry.baseRevenue = custEntry.baseRevenue.plus(oBase);
      custEntry.totalWithVat = custEntry.totalWithVat.plus(oTotal);
      custEntry.bonifiedValue = custEntry.bonifiedValue.plus(oBonif);
      customerSalesMap.set(order.customerId, custEntry);

      for (const item of order.items) {
        const sku = item.product?.sku || item.productSkuSnapshot;
        const name = item.product?.name || item.productNameSnapshot;
        const category = item.product?.category || 'General';
        const brand = item.product?.brand || item.customBrandHint || 'GENERAL';
        const key = `${item.productId || 'custom'}__${sku}`;

        if (item.esBonificado) {
          totalUnitsBonified += item.quantity;
        } else {
          totalUnitsSold += item.quantity;
        }

        const lineBase = item.esBonificado
          ? new Decimal(0)
          : new Decimal(item.lineTotal.toString());
        const lineBonifVal = item.esBonificado
          ? new Decimal(item.referenceUnitPrice.toString()).times(item.quantity)
          : new Decimal(0);

        const costInfo = params.includeCostAnalytics ? bestCostBySku.get(sku) : undefined;
        if (params.includeCostAnalytics) {
          if (costInfo) {
            itemsWithCost++;
            knownCostRevenueBase = knownCostRevenueBase.plus(lineBase);
            totalEstimatedCost = totalEstimatedCost.plus(costInfo.amount.times(item.quantity));
          } else {
            itemsMissingCost++;
          }
        }

        const pEntry = productMap.get(key) || {
          productId: item.productId,
          sku,
          productName: name,
          brand,
          category,
          unitsSold: 0,
          unitsBonified: 0,
          baseRevenue: new Decimal(0),
          bonifiedValue: new Decimal(0),
          unitCost: costInfo ? costInfo.amount : null,
          costSource: costInfo ? costInfo.source : null,
          totalCost: costInfo ? new Decimal(0) : null,
        };

        if (item.esBonificado) pEntry.unitsBonified += item.quantity;
        else pEntry.unitsSold += item.quantity;
        pEntry.baseRevenue = pEntry.baseRevenue.plus(lineBase);
        pEntry.bonifiedValue = pEntry.bonifiedValue.plus(lineBonifVal);
        if (costInfo && pEntry.totalCost !== null) {
          pEntry.totalCost = pEntry.totalCost.plus(costInfo.amount.times(item.quantity));
        }

        productMap.set(key, pEntry);
      }
    }

    const totalUnitsDelivered = totalUnitsSold + totalUnitsBonified;
    const bonifPct =
      totalUnitsDelivered > 0 ? (totalUnitsBonified / totalUnitsDelivered) * 100 : 0;
    const avgTicket =
      activeOrdersCount > 0 ? totalWithVat.dividedBy(activeOrdersCount) : new Decimal(0);

    // Salud de cartera y cuentas por cobrar
    let totalReceivables = new Decimal(0);
    let debtorsCount = 0;
    let missingPhoneCount = 0;
    let missingEmailCount = 0;
    let missingTaxIdCount = 0;
    let missingAddressCount = 0;
    let incompleteCustomersCount = 0;

    for (const c of customers) {
      const bal = new Decimal(c.currentBalance.toString());
      if (bal.greaterThan(0)) {
        totalReceivables = totalReceivables.plus(bal);
        debtorsCount++;
      }
      const noPhone = !c.phoneWhatsapp || !c.phoneWhatsapp.trim();
      const noEmail = !c.email || !c.email.trim();
      const noTax = !c.taxId || !c.taxId.trim();
      const noAddr = !c.address || !c.address.trim();
      if (noPhone) missingPhoneCount++;
      if (noEmail) missingEmailCount++;
      if (noTax) missingTaxIdCount++;
      if (noAddr) missingAddressCount++;
      if (noPhone || noEmail || noTax || noAddr) incompleteCustomersCount++;
    }

    const productsList = Array.from(productMap.values())
      .sort((a, b) => b.baseRevenue.minus(a.baseRevenue).toNumber())
      .map((p) => {
        const totalQty = p.unitsSold + p.unitsBonified;
        const pct = totalQty > 0 ? (p.unitsBonified / totalQty) * 100 : 0;
        const estimatedProfit =
          params.includeCostAnalytics && p.totalCost !== null
            ? p.baseRevenue.minus(p.totalCost)
            : null;
        const marginPct =
          estimatedProfit !== null && p.baseRevenue.greaterThan(0)
            ? estimatedProfit.dividedBy(p.baseRevenue).times(100)
            : null;

        return {
          productId: p.productId,
          sku: p.sku,
          productName: p.productName,
          brand: p.brand,
          category: p.category,
          unitsSold: p.unitsSold,
          unitsBonified: p.unitsBonified,
          totalUnitsDelivered: totalQty,
          bonificationUnitPercentage: `${pct.toFixed(2)}%`,
          revenueCollectedBilled: p.baseRevenue.toFixed(2),
          bonifiedReferenceCost: p.bonifiedValue.toFixed(2),
          ...(params.includeCostAnalytics
            ? {
                unitCost: p.unitCost ? p.unitCost.toFixed(2) : null,
                costSource: p.costSource,
                totalCost: p.totalCost ? p.totalCost.toFixed(2) : null,
                estimatedProfit: estimatedProfit ? estimatedProfit.toFixed(2) : null,
                marginPercentage: marginPct !== null ? `${marginPct.toFixed(1)}%` : null,
              }
            : {}),
        };
      });

    const topCustomers = Array.from(customerSalesMap.values())
      .sort((a, b) => b.totalWithVat.minus(a.totalWithVat).toNumber())
      .slice(0, 12)
      .map((c) => ({
        customerId: c.customerId,
        code: c.code,
        businessName: c.businessName,
        city: c.city,
        ordersCount: c.ordersCount,
        baseRevenue: c.baseRevenue.toFixed(2),
        totalWithVat: c.totalWithVat.toFixed(2),
        bonifiedValue: c.bonifiedValue.toFixed(2),
      }));

    const dailySeries = Array.from(dailyMap.values()).map((d) => ({
      date: d.date,
      orders: d.orders,
      baseRevenue: Number(d.baseRevenue.toFixed(2)),
      totalWithVat: Number(d.totalWithVat.toFixed(2)),
      bonifiedValue: Number(d.bonifiedValue.toFixed(2)),
    }));

    const estimatedGrossProfit = knownCostRevenueBase.minus(totalEstimatedCost);
    const estimatedMarginPct = knownCostRevenueBase.greaterThan(0)
      ? estimatedGrossProfit.dividedBy(knownCostRevenueBase).times(100)
      : null;

    return {
      kpis: {
        activeOrdersCount,
        cancelledOrdersCount,
        totalBaseRevenue: totalBaseRevenue.toFixed(2),
        totalVatAmount: totalVatAmount.toFixed(2),
        totalWithVat: totalWithVat.toFixed(2),
        totalPaid: totalPaid.toFixed(2),
        totalPending: totalPending.toFixed(2),
        averageTicket: avgTicket.toFixed(2),
        totalUnitsSold,
        totalUnitsBonified,
        totalUnitsDelivered,
        bonificationUnitPercentage: `${bonifPct.toFixed(2)}%`,
        totalRevenueCollected: totalBaseRevenue.toFixed(2),
        totalBonifiedReferenceCost: totalBonifiedValue.toFixed(2),
      },
      profitability: params.includeCostAnalytics
        ? {
            coveredRevenueBase: knownCostRevenueBase.toFixed(2),
            totalEstimatedCost: totalEstimatedCost.toFixed(2),
            estimatedGrossProfit: estimatedGrossProfit.toFixed(2),
            estimatedMarginPercentage:
              estimatedMarginPct !== null ? `${estimatedMarginPct.toFixed(1)}%` : null,
            itemsWithCost,
            itemsMissingCost,
            totalOffersCatalog: costOffers.length,
          }
        : null,
      portfolioHealth: {
        totalActiveCustomers: customers.length,
        debtorsCount,
        totalReceivables: totalReceivables.toFixed(2),
        incompleteCustomersCount,
        missingPhoneCount,
        missingEmailCount,
        missingTaxIdCount,
        missingAddressCount,
      },
      dailySeries,
      topCustomers,
      details: productsList,
    };
  }

  // Alias compatible con endpoint anterior
  async getSalesVsBonifications(from?: string, to?: string, includeCostAnalytics = false) {
    return this.getBusinessOverview({ from, to, includeCostAnalytics });
  }
}
