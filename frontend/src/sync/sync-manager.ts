import { db } from '../db/dexie.db';
import { ApiClient } from '../services/api.client';
import { useAuthStore } from '../store/auth.store';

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

      if (response && response.results) {
        for (const res of response.results) {
          const outboxRecord = queuedItems.find((q) => q.id === res.outboxId);
          if (!outboxRecord) continue;

          if (res.status === 'PROCESSED' || res.status === 'ALREADY_PROCESSED') {
            processedCount++;

            // Actualizar registro de la orden o pago local
            if (outboxRecord.operationType === 'CREATE_ORDER') {
              await db.orders_local.update(outboxRecord.entityId, {
                syncStatus: 'SYNCED',
                officialNumber: res.officialNumber,
                publicPdfUrl: res.publicPdfUrl,
                whatsappClickToChatUrl: res.whatsappClickToChatUrl,
                customerResultingBalance: res.customerResultingBalance,
              });

              // Si se procesó, sincronizar el saldo del cliente
              const order = await db.orders_local.get(outboxRecord.entityId);
              if (order) {
                await db.customers.update(order.customerId, {
                  currentBalance: res.customerResultingBalance,
                  pendingLocalDelta: '0.00',
                });
              }
            } else if (outboxRecord.operationType === 'CREATE_PAYMENT') {
              await db.payments_local.update(outboxRecord.entityId, {
                syncStatus: 'SYNCED',
                officialReceiptNumber: res.officialReceiptNumber,
              });

              const payment = await db.payments_local.get(outboxRecord.entityId);
              if (payment) {
                await db.customers.update(payment.customerId, {
                  currentBalance: res.customerResultingBalance,
                  pendingLocalDelta: '0.00',
                });
              }
            }

            // Eliminar de outbox
            await db.sync_outbox.delete(outboxRecord.id);
          } else {
            errorCount++;
            await db.sync_outbox.update(outboxRecord.id, {
              status: 'ERROR',
              lastError: res.error,
              retryCount: outboxRecord.retryCount + 1,
            });
          }
        }
      }
    } catch (err: any) {
      console.warn('[SyncManager] Error procesando outbox batch:', err.message);
    } finally {
      this.isSyncing = false;
    }

    return { processed: processedCount, errors: errorCount };
  }
}
