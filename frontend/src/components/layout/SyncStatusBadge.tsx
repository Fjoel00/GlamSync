import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Decimal from 'decimal.js';
import { db, OutboxItem } from '../../db/dexie.db';
import { SyncManager } from '../../sync/sync-manager';
import { useSyncStatus } from '../../sync/useSyncStatus';
import { Wifi, WifiOff, RefreshCw, AlertCircle, RotateCcw, Trash2, X } from 'lucide-react';

export const SyncStatusBadge: React.FC = () => {
  const { isOnline, isSyncing, pendingCount, errorCount, triggerSync } = useSyncStatus();
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const errorItems = useLiveQuery(
    () => db.sync_outbox.where('status').equals('ERROR').toArray(),
    [],
    [],
  );

  const handleRetryItem = async (item: OutboxItem) => {
    await db.sync_outbox.update(item.id, { status: 'QUEUED', lastError: undefined });
    if (item.operationType === 'CREATE_ORDER') {
      await db.orders_local.update(item.entityId, { syncStatus: 'PENDING', syncError: undefined });
    } else if (item.operationType === 'CREATE_PAYMENT') {
      await db.payments_local.update(item.entityId, { syncStatus: 'PENDING', syncError: undefined });
    }
    await SyncManager.drainOutbox();
  };

  const handleDiscardItem = async (item: OutboxItem) => {
    await db.transaction('rw', [db.sync_outbox, db.orders_local, db.payments_local, db.customers], async () => {
      const customerId = item.payload?.customerId;
      if (customerId) {
        const customer = await db.customers.get(customerId);
        if (customer) {
          let deltaCorrection = new Decimal(0);
          if (item.operationType === 'CREATE_ORDER') {
            const ord = await db.orders_local.get(item.entityId);
            deltaCorrection = new Decimal(ord?.pendingAmount || item.payload?.pendingAmount || 0).negated();
            await db.orders_local.delete(item.entityId);
          } else if (item.operationType === 'CREATE_PAYMENT') {
            const pay = await db.payments_local.get(item.entityId);
            deltaCorrection = new Decimal(pay?.amount || item.payload?.amount || 0);
            await db.payments_local.delete(item.entityId);
          }
          const nextDelta = new Decimal(customer.pendingLocalDelta || 0).plus(deltaCorrection);
          await db.customers.update(customerId, { pendingLocalDelta: nextDelta.toFixed(2) });
        }
      }
      await db.sync_outbox.delete(item.id);
    });
  };

  return (
    <div className="relative flex items-center gap-2">
      {/* Indicador de red */}
      <div
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${
          isOnline
            ? 'bg-safe-bg text-safe border border-safe/20'
            : 'bg-amber-50 text-amber-800 border border-amber-200'
        }`}
      >
        {isOnline ? (
          <>
            <Wifi className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Con conexión</span>
          </>
        ) : (
          <>
            <WifiOff className="w-3.5 h-3.5" />
            <span>Sin conexión</span>
          </>
        )}
      </div>

      {/* Botón de sincronización */}
      <button
        type="button"
        onClick={() => (errorCount > 0 ? setIsDrawerOpen((v) => !v) : triggerSync())}
        disabled={isSyncing || (!isOnline && errorCount === 0)}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition active:scale-95 ${
          errorCount > 0
            ? 'bg-red-600 text-white hover:bg-red-700 shadow-sm'
            : pendingCount > 0
            ? 'bg-coral-500 text-white hover:bg-coral-600 shadow-sm animate-pulse'
            : 'bg-canvas text-ink-secondary hover:bg-coral-50 border border-border'
        } disabled:opacity-50`}
        title={
          errorCount > 0
            ? `${errorCount} operaciones requieren revisión`
            : pendingCount > 0
            ? `${pendingCount} operaciones pendientes de subir`
            : isOnline
            ? 'Sincronizado'
            : 'Sin conexión'
        }
      >
        {errorCount > 0 ? (
          <AlertCircle className="w-3.5 h-3.5" />
        ) : (
          <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
        )}
        <span>
          {isSyncing
            ? 'Sincronizando...'
            : errorCount > 0
            ? `Revisar (${errorCount})`
            : pendingCount > 0
            ? `Pendientes (${pendingCount})`
            : isOnline
            ? 'Al día'
            : 'Offline'}
        </span>
      </button>

      {/* Panel de recuperación de errores de sincronización */}
      {isDrawerOpen && errorItems && errorItems.length > 0 && (
        <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-surface rounded-2xl border border-red-200 shadow-floating z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 bg-red-50 border-b border-red-200 flex items-center justify-between">
            <span className="text-xs font-extrabold text-red-800 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              Errores de sincronización ({errorItems.length})
            </span>
            <button
              type="button"
              onClick={() => setIsDrawerOpen(false)}
              className="p-1 text-red-600 hover:bg-red-100 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-border p-2 space-y-1.5">
            {errorItems.map((item) => (
              <div key={item.id} className="p-2.5 rounded-xl bg-canvas border border-border text-xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-ink-primary">
                    {item.operationType === 'CREATE_ORDER' ? 'Nota de Pedido' : 'Cobro'} ·{' '}
                    <span className="font-mono">{item.payload?.tempCode || item.entityId.slice(0, 8)}</span>
                  </span>
                </div>
                <p className="text-[11px] text-red-700 leading-snug">
                  {item.lastError || 'Error desconocido al sincronizar.'}
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => handleRetryItem(item)}
                    className="flex-1 h-8 bg-coral-500 hover:bg-coral-600 text-white rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reintentar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDiscardItem(item)}
                    className="h-8 px-2.5 bg-surface hover:bg-red-50 text-red-700 border border-red-200 rounded-lg text-[11px] font-bold flex items-center gap-1"
                    title="Descartar operación fallida y revertir saldo local"
                  >
                    <Trash2 className="w-3 h-3" />
                    Descartar
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
