import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { SyncService } from '../src/sync/sync.service';
import { SyncOperationType } from '../src/sync/dto/sync-batch.dto';

test('devuelve el saldo actual al terminar el lote, también en un reintento', async () => {
  const prisma = { customer: { findMany: async (args: any) => {
    assert.deepEqual(args.where.id.in, ['cliente']);
    return [{ id: 'cliente', currentBalance: { toString: () => '80.00' } }];
  } } };
  const orders = { createOrder: async () => ({ status: 'ALREADY_PROCESSED', officialNumber: 'A1', customerResultingBalance: '100.00' }) };
  const service = new SyncService(prisma as any, orders as any, {} as any);
  const result = await service.processBatch('vendedor', { devicePrefix: 'T01', operations: [{ outboxId: 'q1', operationType: SyncOperationType.CREATE_ORDER, idempotencyKey: 'key', payload: { id: 'pedido', customerId: 'cliente' } }] });
  assert.equal(result.results[0].customerResultingBalance, '100.00');
  assert.deepEqual(result.customerBalances, [{ customerId: 'cliente', currentBalance: '80.00' }]);
});
