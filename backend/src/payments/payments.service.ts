import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { DecimalUtil } from '../common/utils/decimal.util';
import { LedgerEntryType } from '@prisma/client';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private prisma: PrismaService,
    private ledgerService: LedgerService,
  ) {}

  async createPayment(sellerId: string, dto: CreatePaymentDto) {
    // 1. Verificar idempotencia
    const existing = await this.prisma.payment.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
    });
    if (existing) {
      this.logger.log(`Cobro ${dto.idempotencyKey} ya fue procesado previamente.`);
      const customer = await this.prisma.customer.findUnique({ where: { id: existing.customerId } });
      return {
        status: 'ALREADY_PROCESSED',
        paymentId: existing.id,
        officialReceiptNumber: existing.officialReceiptNumber,
        customerPreviousBalance: customer?.currentBalance.toString() || '0.00',
        customerResultingBalance: customer?.currentBalance.toString() || '0.00',
      };
    }

    const amount = DecimalUtil.round(dto.amount);
    if (!amount.isPositive() || amount.isZero()) {
      throw new BadRequestException('El monto del cobro debe ser estrictamente mayor a 0.');
    }

    // 2. Transacción atómica
    return this.prisma.$transaction(
      async (tx) => {
        // Bloquear fila del cliente
        const lockedCustomer = await this.ledgerService.lockCustomerForUpdate(tx, dto.customerId);
        const previousBalance = lockedCustomer.currentBalance;

        // Obtener correlativo de recibo oficial
        const officialReceiptNumber = await this.ledgerService.getNextOfficialNumber(tx, 'RECIBO');

        const payment = await tx.payment.create({
          data: {
            id: dto.id,
            idempotencyKey: dto.idempotencyKey,
            tempCode: dto.tempCode,
            officialReceiptNumber,
            customerId: dto.customerId,
            sellerId,
            orderNoteId: dto.orderNoteId || null,
            amount,
            paymentMethod: dto.paymentMethod,
            reference: dto.reference,
            notes: dto.notes,
            createdOfflineAt: new Date(dto.createdOfflineAt),
          },
        });

        // Registrar abono en Ledger (CREDIT_STANDALONE_PAYMENT)
        const creditRes = await this.ledgerService.appendLedgerEntry(tx, {
          customerId: dto.customerId,
          entryType: LedgerEntryType.CREDIT_STANDALONE_PAYMENT,
          paymentId: payment.id,
          orderNoteId: dto.orderNoteId || null,
          debit: 0,
          credit: amount,
          description: `Cobro ${officialReceiptNumber} (${dto.paymentMethod})${dto.reference ? ` Ref: ${dto.reference}` : ''}`,
          occurredAt: new Date(dto.createdOfflineAt),
        });

        return {
          status: 'PROCESSED',
          paymentId: payment.id,
          officialReceiptNumber,
          customerPreviousBalance: previousBalance.toString(),
          customerResultingBalance: creditRes.resultingBalance.toString(),
        };
      },
      {
        isolationLevel: 'ReadCommitted',
        timeout: 10000,
      },
    );
  }

  async findAll(customerId?: string) {
    return this.prisma.payment.findMany({
      where: customerId ? { customerId } : {},
      include: {
        customer: { select: { id: true, code: true, businessName: true } },
        seller: { select: { id: true, fullName: true, devicePrefix: true } },
      },
      orderBy: { createdOfflineAt: 'desc' },
      take: 100,
    });
  }
}
