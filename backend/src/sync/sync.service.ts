import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { PaymentsService } from '../payments/payments.service';
import { SyncBatchDto, SyncOperationType } from './dto/sync-batch.dto';

@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private prisma: PrismaService,
    private ordersService: OrdersService,
    private paymentsService: PaymentsService,
  ) {}

  async getBootstrapDelta(since?: string) {
    const sinceDate = since ? new Date(since) : new Date(0);
    const serverTimestamp = new Date().toISOString();

    const [products, promotions, customers] = await Promise.all([
      this.prisma.product.findMany({
        where: { updatedAt: { gte: sinceDate } },
        orderBy: { updatedAt: 'asc' },
      }),
      this.prisma.promotion.findMany({
        where: { updatedAt: { gte: sinceDate } },
        include: {
          items: true,
        },
        orderBy: { updatedAt: 'asc' },
      }),
      this.prisma.customer.findMany({
        where: { updatedAt: { gte: sinceDate } },
        orderBy: { updatedAt: 'asc' },
      }),
    ]);

    return {
      serverTimestamp,
      products,
      promotions,
      customers,
    };
  }

  async processBatch(sellerId: string, batchDto: SyncBatchDto) {
    this.logger.log(`Procesando lote de sincronización de ${batchDto.devicePrefix} (${batchDto.operations.length} operaciones)`);
    const results = [];

    for (const op of batchDto.operations) {
      try {
        if (op.operationType === SyncOperationType.CREATE_ORDER) {
          const res = await this.ordersService.createOrder(sellerId, op.payload);
          results.push({
            outboxId: op.outboxId,
            entityId: op.payload.id,
            status: res.status,
            officialNumber: res.officialNumber,
            officialReceiptNumber: res.officialReceiptNumber,
            customerPreviousBalance: res.customerPreviousBalance,
            customerResultingBalance: res.customerResultingBalance,
            publicPdfUrl: res.publicPdfUrl,
            whatsappClickToChatUrl: res.whatsappClickToChatUrl,
            emailQueued: res.emailQueued,
          });
        } else if (op.operationType === SyncOperationType.CREATE_PAYMENT) {
          const res = await this.paymentsService.createPayment(sellerId, op.payload);
          results.push({
            outboxId: op.outboxId,
            entityId: op.payload.id,
            status: res.status,
            officialReceiptNumber: res.officialReceiptNumber,
            customerPreviousBalance: res.customerPreviousBalance,
            customerResultingBalance: res.customerResultingBalance,
          });
        } else {
          results.push({
            outboxId: op.outboxId,
            status: 'ERROR',
            error: `Tipo de operación desconocida: ${op.operationType}`,
          });
        }
      } catch (err: any) {
        this.logger.error(`Error procesando outboxId ${op.outboxId}: ${err.message}`);
        results.push({
          outboxId: op.outboxId,
          entityId: op.payload?.id,
          status: 'ERROR',
          error: err.message,
        });
      }
    }

    const successfulCustomerIds = [...new Set(
      batchDto.operations
        .filter((op) => results.some((result) => result.outboxId === op.outboxId &&
          (result.status === 'PROCESSED' || result.status === 'ALREADY_PROCESSED')))
        .map((op) => op.payload.customerId)
        .filter((id): id is string => typeof id === 'string'),
    )];
    const customers = await this.prisma.customer.findMany({
      where: { id: { in: successfulCustomerIds } },
      select: { id: true, currentBalance: true },
    });

    return {
      processedAt: new Date().toISOString(),
      results,
      customerBalances: customers.map((customer) => ({
        customerId: customer.id,
        currentBalance: customer.currentBalance.toString(),
      })),
    };
  }
}
