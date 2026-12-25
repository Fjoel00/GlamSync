import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import Decimal from 'decimal.js';
import { OrdersService } from '../src/orders/orders.service';
import { getJwtSecret } from '../src/common/utils/jwt-secret.util';

test('calcula Base Imponible + IVA 21% excluyendo líneas bonificadas 3+3 y respetando precios manuales', async () => {
  let capturedOrderCreate: any = null;
  let capturedLedgerDebit: any = null;

  const tx: any = {
    product: { findMany: async () => [] },
    orderNote: {
      create: async (args: any) => {
        capturedOrderCreate = args.data;
        return {
          ...args.data,
          publicToken: '11111111-1111-4111-8111-111111111111',
          customer: { id: 'c1', code: '00001', businessName: 'Salón Test', phoneWhatsapp: '600111222' },
          seller: { fullName: 'Javier', devicePrefix: '76' },
          items: args.data.items.create,
        };
      },
      update: async (args: any) => ({
        ...capturedOrderCreate,
        ...args.data,
        publicToken: '11111111-1111-4111-8111-111111111111',
        customer: { id: 'c1', code: '00001', businessName: 'Salón Test', phoneWhatsapp: '600111222' },
        seller: { fullName: 'Javier', devicePrefix: '76' },
        items: capturedOrderCreate.items.create,
      }),
    },
    catalogReviewItem: { create: async () => ({}) },
    payment: { create: async () => ({ id: 'p1' }) },
  };

  const prisma: any = {
    orderNote: {
      findUnique: async () => null,
      update: async () => ({}),
    },
    customer: {
      findUnique: async () => ({ id: 'c1', businessName: 'Salón Test' }),
    },
    $transaction: async (cb: any) => cb(tx),
  };

  const ledger: any = {
    lockCustomerForUpdate: async () => ({ id: 'c1', businessName: 'Salón Test', currentBalance: new Decimal('10.00') }),
    getNextMonthlyOrderNumber: async () => 'NP-202612-0001',
    appendLedgerEntry: async (_tx: any, params: any) => {
      capturedLedgerDebit = params;
      return { entryId: 'le1', resultingBalance: new Decimal('10.00').plus(params.debit) };
    },
  };

  const pdf: any = { generateOrderPdf: async () => '/tmp/test.pdf' };
  const email: any = { sendOrderVoucherEmail: async () => {} };
  const whatsapp: any = { buildClickToChatUrl: () => 'https://wa.me/34600111222' };

  const service = new OrdersService(prisma, ledger, pdf, email, whatsapp);

  const res = await service.createOrder('seller-1', {
    id: '00000000-0000-4000-8000-000000000001',
    idempotencyKey: '00000000-0000-4000-8000-000000000002',
    tempCode: 'PROV-76-261225-001',
    customerId: '00000000-0000-4000-8000-000000000010',
    paymentCondition: 'UNPAID_CC',
    subtotalGross: '100.00',
    vatRate: '21.00',
    totalBonifiedValue: '30.00',
    totalAmount: '121.00',
    paidAmount: '0.00',
    pendingAmount: '121.00',
    createdOfflineAt: '2026-12-25T10:00:00.000Z',
    items: [
      {
        id: '00000000-0000-4000-8000-000000000101',
        productSkuSnapshot: 'ING-01',
        productNameSnapshot: 'Tinte ING 7.1',
        quantity: 10,
        esBonificado: false,
        referenceUnitPrice: '12.00',
        unitPrice: '10.00', // precio editado manualmente
        lineTotal: '100.00',
      },
      {
        id: '00000000-0000-4000-8000-000000000102',
        productSkuSnapshot: 'ING-01',
        productNameSnapshot: 'Tinte ING 7.1 (BONIFICADO)',
        quantity: 3,
        esBonificado: true,
        referenceUnitPrice: '10.00',
        unitPrice: '0.00',
        lineTotal: '0.00',
      },
    ],
  });

  assert.equal(res.officialNumber, 'NP-202612-0001');
  assert.equal(capturedOrderCreate.subtotalGross.toFixed(2), '100.00');
  assert.equal(capturedOrderCreate.vatRate.toFixed(2), '21.00');
  assert.equal(capturedOrderCreate.vatAmount.toFixed(2), '21.00');
  assert.equal(capturedOrderCreate.totalAmount.toFixed(2), '121.00');
  assert.equal(capturedOrderCreate.totalBonifiedValue.toFixed(2), '30.00');
  assert.equal(capturedLedgerDebit.debit.toFixed(2), '121.00');
  assert.equal(res.customerResultingBalance, '131');
});

test('anular nota conserva su número y reversa el total en el libro mayor', async () => {
  let ledgerArgs: any = null;
  let updatedData: any = null;

  const existingOrder = {
    id: 'ord-4',
    officialNumber: 'NP-202612-0004',
    tempCode: 'PROV-4',
    status: 'CONFIRMED',
    customerId: 'c1',
    subtotalGross: new Decimal('50.00'),
    vatRate: new Decimal('21.00'),
    vatAmount: new Decimal('10.50'),
    totalBonifiedValue: new Decimal('0.00'),
    totalAmount: new Decimal('60.50'),
    paidAmount: new Decimal('0.00'),
    pendingAmount: new Decimal('60.50'),
    customerPreviousBalance: new Decimal('0.00'),
    customerResultingBalance: new Decimal('60.50'),
    publicToken: '22222222-2222-4222-8222-222222222222',
    createdOfflineAt: new Date('2026-12-25T10:00:00.000Z'),
    customer: { code: '00001', businessName: 'Salón', phoneWhatsapp: '' },
    seller: { fullName: 'Javier', devicePrefix: '76' },
    items: [],
  };

  const tx: any = {
    orderNote: {
      findUnique: async () => existingOrder,
      update: async (args: any) => {
        updatedData = args.data;
        return { ...existingOrder, ...args.data };
      },
    },
    catalogReviewItem: { updateMany: async () => ({}) },
  };

  const prisma: any = {
    orderNote: { update: async () => ({}) },
    $transaction: async (cb: any) => cb(tx),
  };

  const ledger: any = {
    appendLedgerEntry: async (_tx: any, params: any) => {
      ledgerArgs = params;
      return { entryId: 'le-rev', resultingBalance: new Decimal('0.00') };
    },
  };

  const service = new OrdersService(
    prisma,
    ledger,
    { generateOrderPdf: async () => '/tmp/rev.pdf' } as any,
    {} as any,
    { buildClickToChatUrl: () => '' } as any,
  );

  const cancelled = await service.cancelOrder('ord-4', 'Cliente canceló antes del viernes');
  assert.equal(cancelled.status, 'CANCELLED');
  assert.equal(cancelled.officialNumber, 'NP-202612-0004');
  assert.equal(updatedData.cancelReason, 'Cliente canceló antes del viernes');
  assert.equal(ledgerArgs.entryType, 'CREDIT_ORDER_CANCELLATION');
  assert.equal(ledgerArgs.credit.toFixed(2), '60.50');
});

test('getJwtSecret rechaza secreto débil o por defecto en producción', () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.JWT_SECRET;
  try {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'SuperSecretoAlmeriaBeautyOfflineFirstJWT2026!';
    assert.throws(() => getJwtSecret(), /SEGURIDAD CRÍTICA/);

    process.env.JWT_SECRET = 'corto';
    assert.throws(() => getJwtSecret(), /SEGURIDAD CRÍTICA/);

    process.env.JWT_SECRET = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0';
    assert.equal(getJwtSecret(), 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0');
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});
