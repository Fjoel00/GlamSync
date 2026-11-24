import { db, LocalPayment, OutboxItem } from '../dexie.db';
import Decimal from 'decimal.js';

export class LocalPaymentRepository {
  static async generateTempCode(devicePrefix = 'T01'): Promise<string> {
    const today = new Date();
    const yy = String(today.getFullYear()).slice(-2);
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const dateStr = `${yy}${mm}${dd}`;

    const count = await db.payments_local.count();
    const seq = String(count + 1).padStart(3, '0');
    return `REC-${devicePrefix}-${dateStr}-${seq}`;
  }

  static async savePaymentOffline(params: {
    devicePrefix: string;
    customerId: string;
    orderNoteId?: string;
    amount: string;
    paymentMethod: string;
    reference?: string;
    notes?: string;
  }): Promise<LocalPayment> {
    const paymentId = crypto.randomUUID();
    const idempotencyKey = crypto.randomUUID();
    const tempCode = await this.generateTempCode(params.devicePrefix);
    const nowIso = new Date().toISOString();
    const amountDec = new Decimal(params.amount || 0);

    return await db.transaction('rw', [db.payments_local, db.customers, db.sync_outbox], async () => {
      // 1. Descontar saldo optimista del cliente
      const customer = await db.customers.get(params.customerId);
      if (customer) {
        const prevDelta = new Decimal(customer.pendingLocalDelta || 0);
        const newDelta = prevDelta.minus(amountDec);
        await db.customers.update(params.customerId, {
          pendingLocalDelta: newDelta.toFixed(2),
        });
      }

      // 2. Guardar LocalPayment
      const localPayment: LocalPayment = {
        id: paymentId,
        idempotencyKey,
        tempCode,
        customerId: params.customerId,
        orderNoteId: params.orderNoteId,
        amount: amountDec.toFixed(2),
        paymentMethod: params.paymentMethod,
        reference: params.reference,
        notes: params.notes,
        syncStatus: 'PENDING',
        createdOfflineAt: nowIso,
      };

      await db.payments_local.put(localPayment);

      // 3. Encolar en sync_outbox
      const outboxItem: OutboxItem = {
        id: crypto.randomUUID(),
        operationType: 'CREATE_PAYMENT',
        entityId: paymentId,
        idempotencyKey,
        payload: {
          id: paymentId,
          idempotencyKey,
          tempCode,
          customerId: params.customerId,
          orderNoteId: params.orderNoteId,
          amount: localPayment.amount,
          paymentMethod: params.paymentMethod,
          reference: params.reference,
          notes: params.notes,
          createdOfflineAt: nowIso,
        },
        status: 'QUEUED',
        retryCount: 0,
        createdAt: nowIso,
      };

      await db.sync_outbox.put(outboxItem);

      return localPayment;
    });
  }
}
