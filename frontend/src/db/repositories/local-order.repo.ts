import { db, LocalOrder, LocalOrderItem, OutboxItem } from '../dexie.db';
import Decimal from 'decimal.js';

export class LocalOrderRepository {
  static async generateTempCode(devicePrefix = 'T01'): Promise<string> {
    const today = new Date();
    const yy = String(today.getFullYear()).slice(-2);
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const dateStr = `${yy}${mm}${dd}`;

    const count = await db.orders_local.count();
    const seq = String(count + 1).padStart(3, '0');
    return `PROV-${devicePrefix}-${dateStr}-${seq}`;
  }

  static async saveOrderOffline(params: {
    devicePrefix: string;
    customerId: string;
    paymentCondition: 'UNPAID_CC' | 'PAID_FULL' | 'PARTIAL_PAYMENT';
    subtotalGross: string;
    vatRate?: string;
    vatAmount?: string;
    totalBonifiedValue: string;
    totalAmount: string;
    paidAmount: string;
    notes?: string;
    items: Array<{
      id?: string;
      cartItemId?: string;
      productId?: string | null;
      promotionId?: string | null;
      parentLineId?: string | null;
      productSkuSnapshot: string;
      productNameSnapshot: string;
      quantity: number;
      esBonificado: boolean;
      referenceUnitPrice: string;
      unitPrice: string;
      lineTotal: string;
      isCustomItem?: boolean;
      customBrandHint?: string | null;
    }>;
    initialPayment?: {
      amount: string;
      paymentMethod: string;
      reference?: string;
    };
  }): Promise<LocalOrder> {
    const orderId = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    const tempCode = await this.generateTempCode(params.devicePrefix);
    const nowIso = new Date().toISOString();

    const totalDec = new Decimal(params.totalAmount || 0);
    const paidDec = new Decimal(params.paidAmount || 0);
    const pendingDec = totalDec.minus(paidDec);

    let initialPaymentObj: LocalOrder['initialPayment'] = undefined;
    if (paidDec.greaterThan(0) && params.initialPayment) {
      initialPaymentObj = {
        id: crypto.randomUUID(),
        tempCode: `REC-${tempCode}`,
        amount: paidDec.toFixed(2),
        paymentMethod: params.initialPayment.paymentMethod,
        reference: params.initialPayment.reference,
      };
    }

    return await db.transaction('rw', [db.orders_local, db.customers, db.sync_outbox], async () => {
      // 1. Obtener cliente local y calcular saldo
      const customer = await db.customers.get(params.customerId);
      const serverBalance = new Decimal(customer?.currentBalance || 0);
      const prevDelta = new Decimal(customer?.pendingLocalDelta || 0);
      const previousTotalBalance = serverBalance.plus(prevDelta);

      // El nuevo saldo optimista aumenta por la parte NO pagada de la nota (pendingDec)
      const newDelta = prevDelta.plus(pendingDec);
      const resultingTotalBalance = serverBalance.plus(newDelta);

      // Actualizar cliente localmente
      if (customer) {
        await db.customers.update(params.customerId, {
          pendingLocalDelta: newDelta.toFixed(2),
        });
      }

      // 2. Mapear renglones con preservación estricta de UUIDs para parentLineId
      const itemUuidMap = new Map<string, string>();
      params.items.forEach((it) => {
        const key = it.cartItemId || it.id || crypto.randomUUID();
        itemUuidMap.set(key, key);
      });

      const orderItems: LocalOrderItem[] = params.items.map((it) => {
        const finalId = it.cartItemId || it.id || crypto.randomUUID();
        const parentId = it.parentLineId ? itemUuidMap.get(it.parentLineId) || it.parentLineId : null;
        return {
          id: finalId,
          productId: it.productId || null,
          promotionId: it.promotionId || null,
          parentLineId: parentId,
          productSkuSnapshot: it.productSkuSnapshot,
          productNameSnapshot: it.productNameSnapshot,
          quantity: it.quantity,
          esBonificado: it.esBonificado,
          referenceUnitPrice: new Decimal(it.referenceUnitPrice || 0).toFixed(2),
          unitPrice: new Decimal(it.unitPrice || 0).toFixed(2),
          lineTotal: new Decimal(it.lineTotal || 0).toFixed(2),
          isCustomItem: Boolean(it.isCustomItem),
          customBrandHint: it.customBrandHint || null,
        };
      });

      // 3. Crear LocalOrder
      const vatRateStr = new Decimal(params.vatRate ?? '21.00').toFixed(2);
      const vatAmountStr =
        params.vatAmount !== undefined
          ? new Decimal(params.vatAmount).toFixed(2)
          : new Decimal(params.subtotalGross).times(vatRateStr).dividedBy(100).toDecimalPlaces(2).toFixed(2);

      const localOrder: LocalOrder = {
        id: orderId,
        idempotencyKey,
        tempCode,
        status: 'CONFIRMED',
        customerId: params.customerId,
        paymentCondition: params.paymentCondition,
        subtotalGross: new Decimal(params.subtotalGross).toFixed(2),
        vatRate: vatRateStr,
        vatAmount: vatAmountStr,
        totalBonifiedValue: new Decimal(params.totalBonifiedValue).toFixed(2),
        totalAmount: totalDec.toFixed(2),
        paidAmount: paidDec.toFixed(2),
        pendingAmount: pendingDec.toFixed(2),
        customerPreviousBalance: previousTotalBalance.toFixed(2),
        customerResultingBalance: resultingTotalBalance.toFixed(2),
        notes: params.notes,
        syncStatus: 'PENDING',
        createdOfflineAt: nowIso,
        items: orderItems,
        initialPayment: initialPaymentObj,
      };

      await db.orders_local.put(localOrder);

      // 4. Encolar en sync_outbox
      const outboxPayload = {
        id: orderId,
        idempotencyKey,
        tempCode,
        customerId: params.customerId,
        paymentCondition: params.paymentCondition,
        subtotalGross: localOrder.subtotalGross,
        vatRate: localOrder.vatRate,
        vatAmount: localOrder.vatAmount,
        totalBonifiedValue: localOrder.totalBonifiedValue,
        totalAmount: localOrder.totalAmount,
        paidAmount: localOrder.paidAmount,
        pendingAmount: localOrder.pendingAmount,
        notes: params.notes,
        createdOfflineAt: nowIso,
        initialPayment: initialPaymentObj,
        items: orderItems,
      };

      const outboxItem: OutboxItem = {
        id: crypto.randomUUID(),
        operationType: 'CREATE_ORDER',
        entityId: orderId,
        idempotencyKey,
        payload: outboxPayload,
        status: 'QUEUED',
        retryCount: 0,
        createdAt: nowIso,
      };

      await db.sync_outbox.put(outboxItem);

      return localOrder;
    });
  }
}
