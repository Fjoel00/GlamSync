import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';

Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  configurable: true,
});

test('conserva operaciones pendientes y usa el saldo final del servidor en reintentos', async () => {
  const { default: Dexie } = await import('dexie');
  Dexie.dependencies.indexedDB = globalThis.indexedDB;
  Dexie.dependencies.IDBKeyRange = globalThis.IDBKeyRange;
  const { db } = await import('../src/db/dexie.db');
  const { ApiClient } = await import('../src/services/api.client');
  const { SyncManager } = await import('../src/sync/sync-manager');

  const customer = { id: 'cliente', code: 'C1', businessName: 'Ejemplo', creditLimit: '0',
    currentBalance: '0.00', pendingLocalDelta: '80.00', isActive: true, updatedAt: new Date().toISOString() };
  await db.customers.put(customer);
  await db.orders_local.put({ id: 'pedido', customerId: 'cliente', pendingAmount: '100.00', syncStatus: 'PENDING' } as any);
  await db.payments_local.put({ id: 'pago', customerId: 'cliente', amount: '20.00', syncStatus: 'PENDING' } as any);
  await db.sync_outbox.bulkPut([
    { id: 'q1', entityId: 'pedido', operationType: 'CREATE_ORDER', payload: { customerId: 'cliente' }, status: 'QUEUED', createdAt: '1', retryCount: 0 },
    { id: 'q2', entityId: 'pago', operationType: 'CREATE_PAYMENT', payload: { customerId: 'cliente' }, status: 'QUEUED', createdAt: '2', retryCount: 0 },
  ] as any);

  ApiClient.post = async () => ({
    results: [
      { outboxId: 'q1', status: 'PROCESSED', customerResultingBalance: '100.00' },
      { outboxId: 'q2', status: 'ERROR', error: 'fallo de prueba' },
    ],
    customerBalances: [{ customerId: 'cliente', currentBalance: '100.00' }],
  }) as any;
  await SyncManager.drainOutbox();
  let saved = await db.customers.get('cliente');
  assert.equal(saved?.currentBalance, '100.00');
  assert.equal(saved?.pendingLocalDelta, '-20.00');
  assert.equal((await db.sync_outbox.get('q2'))?.status, 'ERROR');
  assert.equal(await db.sync_outbox.get('q1'), undefined);

  await db.sync_outbox.update('q2', { status: 'QUEUED' });
  ApiClient.post = async () => ({
    results: [{ outboxId: 'q2', status: 'ALREADY_PROCESSED', customerResultingBalance: '15.00' }],
    customerBalances: [{ customerId: 'cliente', currentBalance: '80.00' }],
  }) as any;
  await SyncManager.drainOutbox();
  saved = await db.customers.get('cliente');
  assert.equal(saved?.currentBalance, '80.00');
  assert.equal(saved?.pendingLocalDelta, '0.00');
  assert.equal(await db.sync_outbox.count(), 0);

  await db.payments_local.put({ id: 'pago2', customerId: 'cliente', amount: '10.00', syncStatus: 'PENDING' } as any);
  await db.customers.update('cliente', { pendingLocalDelta: '-10.00' });
  await db.sync_outbox.put({ id: 'q3', entityId: 'pago2', operationType: 'CREATE_PAYMENT', payload: { customerId: 'cliente' }, status: 'QUEUED', createdAt: '3', retryCount: 0 } as any);
  ApiClient.post = async () => ({ results: [{ outboxId: 'q3', status: 'PROCESSED' }], customerBalances: [] }) as any;
  await SyncManager.drainOutbox();
  assert.equal((await db.sync_outbox.get('q3'))?.status, 'QUEUED');
  assert.equal((await db.customers.get('cliente'))?.pendingLocalDelta, '-10.00');

  // Si se crea otra operación mientras se espera la respuesta, debe permanecer pendiente.
  ApiClient.post = async () => {
    await db.payments_local.put({ id: 'pago3', customerId: 'cliente', amount: '5.00', syncStatus: 'PENDING' } as any);
    await db.customers.update('cliente', { pendingLocalDelta: '-15.00' });
    await db.sync_outbox.put({ id: 'q4', entityId: 'pago3', operationType: 'CREATE_PAYMENT', payload: { customerId: 'cliente' }, status: 'QUEUED', createdAt: '4', retryCount: 0 } as any);
    return { results: [{ outboxId: 'q3', status: 'PROCESSED' }], customerBalances: [{ customerId: 'cliente', currentBalance: '70.00' }] } as any;
  };
  await SyncManager.drainOutbox();
  saved = await db.customers.get('cliente');
  assert.equal(saved?.currentBalance, '70.00');
  assert.equal(saved?.pendingLocalDelta, '-5.00');
  assert.equal((await db.sync_outbox.get('q4'))?.status, 'QUEUED');
  db.close();
});
