import { db } from '../db/dexie.db';
import { ApiClient } from '../services/api.client';
import { useAuthStore } from '../store/auth.store';
import Decimal from 'decimal.js';

export class SyncManager {
  private static isSyncing = false;
  private static intervalId: any = null;

  static init() {
    window.addEventListener('online', () => {
      console.log('[SyncManager] Conexión recuperada. Disparando sincronización...');
      this.syncAll();
    });

    if (!this.intervalId) {
      this.intervalId = setInterval(() => {
        if (navigator.onLine && useAuthStore.getState().isAuthenticated) {
          this.drainOutbox();
        }
      }, 30000);
    }
  }

  static async syncAll() {
    if (!navigator.onLine || !useAuthStore.getState().isAuthenticated) {
      return;
    }
    await this.syncBootstrap();
    await this.drainOutbox();
  }

  /**
   * Descarga catálogo y saldos consolidados de clientes
   */
  static async syncBootstrap(): Promise<void> {
    try {
      const lastSyncRecord = await db.app_metadata.get('last_sync_bootstrap_at');
      const sinceParam = lastSyncRecord?.value ? `?since=${encodeURIComponent(lastSyncRecord.value)}` : '';

      const data = await ApiClient.get(`/sync/bootstrap${sinceParam}`);

      await db.transaction('rw', [db.products, db.promotions, db.customers, db.app_metadata], async () => {
        if (data.products && data.products.length > 0) {
          await db.products.bulkPut(
            data.products.map((p: any) => ({
              id: p.id,
              sku: p.sku,
              name: p.name,
              category: p.category,
              brand: p.brand || 'GENERAL',
              brandCode: p.brandCode || null,
              line: p.line || null,
              familyName: p.familyName || p.name,
              variantLabel: p.variantLabel || null,
              format: p.format || null,
              barcode: p.barcode || null,
              description: p.description,
              basePrice: p.basePrice.toString(),
              isActive: p.isActive,
              updatedAt: p.updatedAt,
            })),
          );
        }

        if (data.promotions && data.promotions.length > 0) {
          await db.promotions.bulkPut(
            data.promotions.map((pr: any) => ({
              id: pr.id,
              code: pr.code,
              name: pr.name,
              description: pr.description,
              promoPrice: pr.promoPrice.toString(),
              isActive: pr.isActive,
              items: pr.items || [],
              updatedAt: pr.updatedAt,
            })),
          );
        }

        if (data.customers && data.customers.length > 0) {
          for (const c of data.customers) {
            const existing = await db.customers.get(c.id);
            await db.customers.put({
              id: c.id,
              code: c.code,
              businessName: c.businessName,
              contactName: c.contactName,
              taxId: c.taxId,
              email: c.email,
              phoneWhatsapp: c.phoneWhatsapp,
              address: c.address,
              city: c.city,
              zone: c.zone || undefined,
              postalCode: c.postalCode || undefined,
              province: c.province || 'Almería',
              bankName: c.bankName || undefined,
              bankAccount: c.bankAccount || undefined,
              paymentTerm: c.paymentTerm || undefined,
              creditLimit: c.creditLimit.toString(),
              currentBalance: c.currentBalance.toString(),
              pendingLocalDelta: existing?.pendingLocalDelta || '0.00',
              isActive: c.isActive,
              updatedAt: c.updatedAt,
            });
          }
        }

        await db.app_metadata.put({
          key: 'last_sync_bootstrap_at',
          value: data.serverTimestamp,
        });
      });

      console.log('[SyncManager] Bootstrap completado con éxito.');
    } catch (err: any) {
      console.warn('[SyncManager] Fallo bootstrap (posiblemente offline):', err.message);
    }
  }

  /**
   * Sube los eventos encolados en sync_outbox
   */
  static async drainOutbox(): Promise<{ processed: number; errors: number }> {
    if (this.isSyncing) return { processed: 0, errors: 0 };
    if (!navigator.onLine) return { processed: 0, errors: 0 };

    this.isSyncing = true;
    let processedCount = 0;
    let errorCount = 0;

    try {
      const queuedItems = await db.sync_outbox
        .where('status')
        .equals('QUEUED')
        .sortBy('createdAt');

      if (queuedItems.length === 0) {
        this.isSyncing = false;
        return { processed: 0, errors: 0 };
      }

      console.log(`[SyncManager] Enviando ${queuedItems.length} operaciones a /sync/batch...`);
      const user = useAuthStore.getState().user;
      const devicePrefix = user?.devicePrefix || 'T01';

      const payload = {
        devicePrefix,
        operations: queuedItems.map((q) => ({
          outboxId: q.id,
          operationType: q.operationType,
          idempotencyKey: q.idempotencyKey,
          payload: q.payload,
        })),
      };

      const response = await ApiClient.post('/sync/batch', payload);

      if (response && Array.isArray(response.results) && Array.isArray(response.customerBalances)) {
        const resultIds = response.results.map((result: any) => result.outboxId);
        if (new Set(resultIds).size !== resultIds.length) {
          throw new Error('La respuesta contiene operaciones duplicadas');
        }
        const serverBalances = new Map<string, string>(
          response.customerBalances.map((entry: any) => [entry.customerId, entry.currentBalance]),
        );

        // Confirma resultados, saldos y cola en una sola transacción local.
        await db.transaction('rw', [db.orders_local, db.payments_local, db.customers, db.sync_outbox], async () => {
        for (const res of response.results) {
          const outboxRecord = queuedItems.find((q) => q.id === res.outboxId);
          if (!outboxRecord) continue;

          if (res.status === 'PROCESSED' || res.status === 'ALREADY_PROCESSED') {
            const customerId = outboxRecord.payload.customerId;
            const serverBalance = serverBalances.get(customerId);
            const customer = await db.customers.get(customerId);
            if (!customer || serverBalance === undefined) {
              throw new Error(`Falta el saldo actualizado para el cliente ${customerId}`);
            }

            // Actualizar registro de la orden o pago local
            if (outboxRecord.operationType === 'CREATE_ORDER') {
              await db.orders_local.update(outboxRecord.entityId, {
                syncStatus: 'SYNCED',
                officialNumber: res.officialNumber,
                publicPdfUrl: res.publicPdfUrl,
                whatsappClickToChatUrl: res.whatsappClickToChatUrl,
                customerResultingBalance: res.customerResultingBalance,
              });

              const order = await db.orders_local.get(outboxRecord.entityId);
              if (!order) throw new Error('No se encontró el pedido local');
              await db.customers.update(customerId, {
                currentBalance: serverBalance,
                pendingLocalDelta: new Decimal(customer.pendingLocalDelta || 0)
                  .minus(order.pendingAmount).toFixed(2),
              });
            } else if (outboxRecord.operationType === 'CREATE_PAYMENT') {
              await db.payments_local.update(outboxRecord.entityId, {
                syncStatus: 'SYNCED',
                officialReceiptNumber: res.officialReceiptNumber,
              });

              const payment = await db.payments_local.get(outboxRecord.entityId);
              if (!payment) throw new Error('No se encontró el pago local');
              await db.customers.update(customerId, {
                currentBalance: serverBalance,
                pendingLocalDelta: new Decimal(customer.pendingLocalDelta || 0)
                  .plus(payment.amount).toFixed(2),
              });
            }

            // Eliminar de outbox
            await db.sync_outbox.delete(outboxRecord.id);
            processedCount++;
          } else {
            errorCount++;
            await db.sync_outbox.update(outboxRecord.id, {
              status: 'ERROR',
              lastError: res.error,
              retryCount: outboxRecord.retryCount + 1,
            });
          }
        }
        });
      } else {
        throw new Error('La respuesta de sincronización no contiene los saldos necesarios');
      }
    } catch (err: any) {
      processedCount = 0;
      errorCount = 0;
      console.warn('[SyncManager] Error procesando outbox batch:', err.message);
    } finally {
      this.isSyncing = false;
    }

    return { processed: processedCount, errors: errorCount };
  }
}
