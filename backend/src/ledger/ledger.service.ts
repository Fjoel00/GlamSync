import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, LedgerEntryType } from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class LedgerService {
  constructor(private prisma: PrismaService) {}

  /**
   * Obtiene el siguiente correlativo mensual para Notas de Pedido (ej: NP-202612-0001).
   * Reinicia en 1 cada mes calendario (hora Europe/Madrid) y nunca reutiliza números anulados.
   */
  async getNextMonthlyOrderNumber(
    tx: Prisma.TransactionClient,
    referenceDate: Date = new Date(),
  ): Promise<string> {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Madrid',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(referenceDate);

    const year = parts.find((p) => p.type === 'year')?.value || String(referenceDate.getUTCFullYear());
    const month = parts.find((p) => p.type === 'month')?.value || String(referenceDate.getUTCMonth() + 1).padStart(2, '0');

    const docType = `ALBARAN-${year}-${month}`;
    const prefix = `NP-${year}${month}-`;

    const rows = await tx.$queryRaw<Array<{ prefix: string; last_value: number }>>`
      INSERT INTO document_sequences (doc_type, prefix, last_value, updated_at)
      VALUES (${docType}, ${prefix}, 1, NOW())
      ON CONFLICT (doc_type)
      DO UPDATE SET last_value = document_sequences.last_value + 1, updated_at = NOW()
      RETURNING prefix, last_value
    `;

    const seq = rows[0];
    return `${seq.prefix}${String(seq.last_value).padStart(4, '0')}`;
  }

  /**
   * Obtiene el siguiente correlativo oficial atómico para recibos o documentos globales
   */
  async getNextOfficialNumber(
    tx: Prisma.TransactionClient,
    docType: 'ALBARAN' | 'RECIBO',
  ): Promise<string> {
    const defaultPrefix = docType === 'ALBARAN' ? 'ALB-0001-' : 'REC-0001-';
    const rows = await tx.$queryRaw<Array<{ prefix: string; last_value: number }>>`
      INSERT INTO document_sequences (doc_type, prefix, last_value, updated_at)
      VALUES (${docType}, ${defaultPrefix}, 1, NOW())
      ON CONFLICT (doc_type)
      DO UPDATE SET last_value = document_sequences.last_value + 1, updated_at = NOW()
      RETURNING prefix, last_value
    `;

    const seq = rows[0];
    return `${seq.prefix}${String(seq.last_value).padStart(8, '0')}`;
  }

  /**
   * Bloquea la fila del cliente con FOR UPDATE y retorna su saldo actual garantizando aislamiento
   */
  async lockCustomerForUpdate(
    tx: Prisma.TransactionClient,
    customerId: string,
  ): Promise<{ id: string; businessName: string; currentBalance: Decimal }> {
    const rows = await tx.$queryRaw<Array<{ id: string; business_name: string; current_balance: any }>>`
      SELECT id, business_name, current_balance
      FROM customers
      WHERE id = ${customerId}::uuid
      FOR UPDATE
    `;

    if (!rows || rows.length === 0) {
      throw new Error(`Cliente con id ${customerId} no encontrado al bloquear para transacción.`);
    }

    return {
      id: rows[0].id,
      businessName: rows[0].business_name,
      currentBalance: new Decimal(rows[0].current_balance || 0),
    };
  }

  /**
   * Agrega un asiento inmutable en el Libro Mayor (ledger_entries) y actualiza el saldo del cliente
   */
  async appendLedgerEntry(
    tx: Prisma.TransactionClient,
    params: {
      customerId: string;
      entryType: LedgerEntryType;
      orderNoteId?: string;
      paymentId?: string;
      debit?: Decimal | number | string;
      credit?: Decimal | number | string;
      description: string;
      occurredAt: Date;
    },
  ): Promise<{ entryId: string; resultingBalance: Decimal }> {
    const debitDec = new Decimal(params.debit || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const creditDec = new Decimal(params.credit || 0).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

    // Obtener saldo bloqueado
    const customer = await this.lockCustomerForUpdate(tx, params.customerId);

    // Saldo resultante = Saldo anterior + Débito - Crédito
    const newBalance = customer.currentBalance.plus(debitDec).minus(creditDec);

    const entry = await tx.ledgerEntry.create({
      data: {
        customerId: params.customerId,
        entryType: params.entryType,
        orderNoteId: params.orderNoteId || null,
        paymentId: params.paymentId || null,
        debit: debitDec,
        credit: creditDec,
        runningBalance: newBalance,
        description: params.description,
        occurredAt: params.occurredAt,
      },
    });

    await tx.customer.update({
      where: { id: params.customerId },
      data: {
        currentBalance: newBalance,
      },
    });

    return {
      entryId: entry.id,
      resultingBalance: newBalance,
    };
  }
}
