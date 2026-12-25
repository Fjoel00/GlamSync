import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import { PdfService } from '../pdf/pdf.service';
import { EmailService } from '../notifications/email.service';
import { WhatsappService } from '../notifications/whatsapp.service';
import { CreateOrderDto, OrderItemDto } from './dto/create-order.dto';
import { UpdateOrderDto } from './dto/update-order.dto';
import { DecimalUtil } from '../common/utils/decimal.util';
import { LedgerEntryType, OrderStatus, ReviewStatus } from '@prisma/client';
import Decimal from 'decimal.js';
import * as fs from 'fs';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    private prisma: PrismaService,
    private ledgerService: LedgerService,
    private pdfService: PdfService,
    private emailService: EmailService,
    private whatsappService: WhatsappService,
  ) {}

  private calculateTotals(items: OrderItemDto[], rawVatRate?: number | string) {
    if (!items || items.length === 0) {
      throw new BadRequestException('La nota de pedido debe incluir al menos un producto.');
    }

    const vatRate =
      rawVatRate !== undefined && rawVatRate !== null && rawVatRate !== ''
        ? DecimalUtil.round(rawVatRate)
        : new Decimal(21);

    if (vatRate.isNegative() || vatRate.greaterThan(100)) {
      throw new BadRequestException('El porcentaje de IVA debe estar entre 0% y 100%.');
    }

    let calculatedSubtotalGross = new Decimal(0);
    let calculatedBonifiedValue = new Decimal(0);

    const normalizedItems = items.map((item) => {
      if (item.quantity <= 0) {
        throw new BadRequestException(
          `Cantidad inválida (${item.quantity}) para el ítem ${item.productNameSnapshot}`,
        );
      }

      const qty = new Decimal(item.quantity);
      const unitPrice = DecimalUtil.round(item.unitPrice);
      const refPrice = DecimalUtil.round(item.referenceUnitPrice);

      if (unitPrice.isNegative() || refPrice.isNegative()) {
        throw new BadRequestException(
          `El precio de '${item.productNameSnapshot}' no puede ser negativo.`,
        );
      }

      if (item.esBonificado) {
        if (!DecimalUtil.equals(unitPrice, 0) || !DecimalUtil.equals(item.lineTotal, 0)) {
          throw new BadRequestException(
            `El ítem bonificado '${item.productNameSnapshot}' debe tener precio unitario y total de línea en 0,00 €`,
          );
        }
        calculatedBonifiedValue = calculatedBonifiedValue.plus(refPrice.times(qty));
        return {
          ...item,
          referenceUnitPrice: refPrice,
          unitPrice: new Decimal(0),
          lineTotal: new Decimal(0),
        };
      }

      const lineTotal = DecimalUtil.round(unitPrice.times(qty));
      calculatedSubtotalGross = calculatedSubtotalGross.plus(lineTotal);
      return {
        ...item,
        referenceUnitPrice: refPrice,
        unitPrice,
        lineTotal,
      };
    });

    calculatedSubtotalGross = DecimalUtil.round(calculatedSubtotalGross);
    calculatedBonifiedValue = DecimalUtil.round(calculatedBonifiedValue);
    const calculatedVatAmount = DecimalUtil.round(
      calculatedSubtotalGross.times(vatRate).dividedBy(100),
    );
    const calculatedTotal = DecimalUtil.round(calculatedSubtotalGross.plus(calculatedVatAmount));

    return {
      normalizedItems,
      subtotalGross: calculatedSubtotalGross,
      vatRate,
      vatAmount: calculatedVatAmount,
      totalBonifiedValue: calculatedBonifiedValue,
      totalAmount: calculatedTotal,
    };
  }

  private buildPdfPayload(order: any) {
    return {
      officialNumber: order.officialNumber,
      tempCode: order.tempCode,
      status: order.status as 'CONFIRMED' | 'CANCELLED',
      cancelledAt: order.cancelledAt || undefined,
      cancelReason: order.cancelReason || undefined,
      createdOfflineAt: order.createdOfflineAt,
      sellerName: order.seller.fullName,
      agentCode: order.seller.devicePrefix,
      customer: {
        code: order.customer.code,
        businessName: order.customer.businessName,
        contactName: order.customer.contactName || undefined,
        taxId: order.customer.taxId || undefined,
        phoneWhatsapp: order.customer.phoneWhatsapp || undefined,
        address: order.customer.address || undefined,
        city: order.customer.city || undefined,
        zone: order.customer.zone || undefined,
        postalCode: order.customer.postalCode || undefined,
        province: order.customer.province || undefined,
        bankName: order.customer.bankName || undefined,
        bankAccount: order.customer.bankAccount || undefined,
        paymentTerm: order.customer.paymentTerm || undefined,
      },
      items: order.items.map((it: any) => ({
        sku: it.productSkuSnapshot,
        name: it.productNameSnapshot,
        quantity: it.quantity,
        unitPrice: it.unitPrice.toString(),
        referenceUnitPrice: it.referenceUnitPrice.toString(),
        lineTotal: it.lineTotal.toString(),
        esBonificado: it.esBonificado,
      })),
      subtotalGross: order.subtotalGross.toString(),
      vatRate: order.vatRate.toString(),
      vatAmount: order.vatAmount.toString(),
      totalBonifiedValue: order.totalBonifiedValue.toString(),
      totalAmount: order.totalAmount.toString(),
      paidAmount: order.paidAmount.toString(),
      pendingAmount: order.pendingAmount.toString(),
      customerPreviousBalance: order.customerPreviousBalance.toString(),
      customerResultingBalance: order.customerResultingBalance.toString(),
      notes: order.notes,
    };
  }

  private extractMonthlySequence(officialNumber: string): number | null {
    const match = officialNumber.match(/(\d+)$/);
    return match ? parseInt(match[1], 10) : null;
  }

  async createOrder(sellerId: string, dto: CreateOrderDto) {
    // 1. Verificación de Idempotencia estricta
    const existingOrder = await this.prisma.orderNote.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: { customer: true },
    });

    if (existingOrder) {
      this.logger.log(`Orden ${dto.idempotencyKey} ya fue procesada previamente. Retornando resultado.`);
      const baseUrl = process.env.PUBLIC_APP_URL || 'http://localhost';
      const publicPdfUrl = `${baseUrl}/api/v1/public/comprobantes/${existingOrder.publicToken}/pdf`;
      const whatsappUrl = this.whatsappService.buildClickToChatUrl({
        phoneWhatsapp: existingOrder.customer.phoneWhatsapp,
        businessName: existingOrder.customer.businessName,
        officialNumber: existingOrder.officialNumber,
        subtotalGross: existingOrder.subtotalGross.toString(),
        vatAmount: existingOrder.vatAmount.toString(),
        totalAmount: existingOrder.totalAmount.toString(),
        paidAmount: existingOrder.paidAmount.toString(),
        customerResultingBalance: existingOrder.customerResultingBalance.toString(),
        publicPdfUrl,
      });

      return {
        status: 'ALREADY_PROCESSED',
        orderId: existingOrder.id,
        officialNumber: existingOrder.officialNumber,
        customerPreviousBalance: existingOrder.customerPreviousBalance.toString(),
        customerResultingBalance: existingOrder.customerResultingBalance.toString(),
        publicPdfUrl,
        whatsappClickToChatUrl: whatsappUrl,
        emailQueued: false,
      };
    }

    // 2. Verificar existencia del cliente
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
      select: { id: true, businessName: true },
    });
    if (!customer) {
      throw new NotFoundException(`El cliente con ID ${dto.customerId} no fue encontrado.`);
    }

    // 3. Validaciones matemáticas y recálculo determinístico con IVA 21%
    const {
      normalizedItems,
      subtotalGross,
      vatRate,
      vatAmount,
      totalBonifiedValue,
      totalAmount,
    } = this.calculateTotals(dto.items, dto.vatRate);

    const paidAmount = DecimalUtil.round(dto.paidAmount);
    if (paidAmount.isNegative() || paidAmount.greaterThan(totalAmount)) {
      throw new BadRequestException(
        'El monto abonado no puede ser negativo ni superior al total de la nota (IVA incluido).',
      );
    }

    const pendingAmount = totalAmount.minus(paidAmount);
    const createdOfflineDate = new Date(dto.createdOfflineAt);

    // 4. Ejecución Transaccional Atómica con Row Locks
    const result = await this.prisma.$transaction(
      async (tx) => {
        const lockedCustomer = await this.ledgerService.lockCustomerForUpdate(tx, dto.customerId);
        const previousBalance = lockedCustomer.currentBalance;

        // Correlativo mensual secuencial: NP-YYYYMM-0001, 0002, 0003...
        const officialNumber = await this.ledgerService.getNextMonthlyOrderNumber(
          tx,
          createdOfflineDate,
        );

        // Detectar drift o edición manual de precios respecto a tarifa base
        const productIds = normalizedItems
          .map((i) => i.productId)
          .filter((id): id is string => Boolean(id));
        const dbProducts =
          productIds.length > 0
            ? await tx.product.findMany({ where: { id: { in: productIds } } })
            : [];
        const productMap = new Map(dbProducts.map((p) => [p.id, p]));

        let hasPriceDrift = false;
        for (const item of normalizedItems) {
          if (item.productId) {
            const dbProd = productMap.get(item.productId);
            if (dbProd && !item.esBonificado && !item.promotionId) {
              if (!DecimalUtil.equals(dbProd.basePrice, item.unitPrice)) {
                hasPriceDrift = true;
              }
            }
          }
        }

        const order = await tx.orderNote.create({
          data: {
            id: dto.id,
            idempotencyKey: dto.idempotencyKey,
            tempCode: dto.tempCode,
            officialNumber,
            customerId: dto.customerId,
            sellerId,
            status: OrderStatus.CONFIRMED,
            paymentCondition: dto.paymentCondition,
            subtotalGross,
            vatRate,
            vatAmount,
            totalBonifiedValue,
            totalAmount,
            paidAmount,
            pendingAmount,
            customerPreviousBalance: previousBalance,
            customerResultingBalance: previousBalance,
            hasPriceDrift,
            notes: dto.notes,
            createdOfflineAt: createdOfflineDate,
            items: {
              create: normalizedItems.map((it) => ({
                id: it.id,
                productId: it.productId || null,
                promotionId: it.promotionId || null,
                parentLineId: it.parentLineId || null,
                productSkuSnapshot: it.productSkuSnapshot,
                productNameSnapshot: it.productNameSnapshot,
                quantity: it.quantity,
                esBonificado: it.esBonificado,
                referenceUnitPrice: it.referenceUnitPrice,
                unitPrice: it.unitPrice,
                lineTotal: it.lineTotal,
                isCustomItem: Boolean(it.isCustomItem),
                customBrandHint: it.customBrandHint || null,
              })),
            },
          },
          include: {
            customer: true,
            seller: true,
            items: true,
          },
        });

        // Cola de Cuarentena para productos no catalogados
        const customItems = normalizedItems.filter((it) => it.isCustomItem);
        for (const ci of customItems) {
          await tx.catalogReviewItem.create({
            data: {
              orderNoteId: order.id,
              orderItemId: ci.id,
              requestedName: ci.productNameSnapshot,
              requestedBrand: ci.customBrandHint || null,
              soldPrice: ci.unitPrice,
              quantity: ci.quantity,
              sellerId,
              status: ReviewStatus.PENDING_REVIEW,
            },
          });
        }

        // Asiento en Ledger: Cargo total de la orden con IVA
        const debitRes = await this.ledgerService.appendLedgerEntry(tx, {
          customerId: dto.customerId,
          entryType: LedgerEntryType.DEBIT_ORDER,
          orderNoteId: order.id,
          debit: totalAmount,
          credit: 0,
          description: `Nota de Pedido ${officialNumber}`,
          occurredAt: createdOfflineDate,
        });

        let finalBalance = debitRes.resultingBalance;
        let officialReceiptNumber: string | null = null;

        if (paidAmount.greaterThan(0) && dto.initialPayment) {
          officialReceiptNumber = await this.ledgerService.getNextOfficialNumber(tx, 'RECIBO');

          const payment = await tx.payment.create({
            data: {
              id: dto.initialPayment.id,
              idempotencyKey: dto.initialPayment.id,
              tempCode: dto.initialPayment.tempCode,
              officialReceiptNumber,
              customerId: dto.customerId,
              sellerId,
              orderNoteId: order.id,
              amount: paidAmount,
              paymentMethod: dto.initialPayment.paymentMethod,
              reference: dto.initialPayment.reference,
              notes: `Pago inicial registrado en Nota ${officialNumber}`,
              createdOfflineAt: createdOfflineDate,
            },
          });

          const creditRes = await this.ledgerService.appendLedgerEntry(tx, {
            customerId: dto.customerId,
            entryType: LedgerEntryType.CREDIT_INITIAL_PAYMENT,
            orderNoteId: order.id,
            paymentId: payment.id,
            debit: 0,
            credit: paidAmount,
            description: `Abono inicial ${officialReceiptNumber} (${dto.initialPayment.paymentMethod})`,
            occurredAt: createdOfflineDate,
          });

          finalBalance = creditRes.resultingBalance;
        }

        const updatedOrder = await tx.orderNote.update({
          where: { id: order.id },
          data: { customerResultingBalance: finalBalance },
          include: {
            customer: true,
            seller: true,
            items: true,
          },
        });

        return {
          order: updatedOrder,
          officialNumber,
          officialReceiptNumber,
          customerPreviousBalance: previousBalance,
          customerResultingBalance: finalBalance,
        };
      },
      {
        isolationLevel: 'ReadCommitted',
        timeout: 10000,
      },
    );

    // 5. Post-Commit: Generación de PDF y Notificaciones
    const baseUrl = process.env.PUBLIC_APP_URL || 'http://localhost';
    const publicPdfUrl = `${baseUrl}/api/v1/public/comprobantes/${result.order.publicToken}/pdf`;

    try {
      const pdfPath = await this.pdfService.generateOrderPdf(this.buildPdfPayload(result.order));
      await this.prisma.orderNote.update({
        where: { id: result.order.id },
        data: { pdfFilePath: pdfPath },
      });

      this.emailService.sendOrderVoucherEmail(result.order.id).catch((err) => {
        this.logger.error(`Error en envío asíncrono de correo: ${err.message}`);
      });
    } catch (err: any) {
      this.logger.error(`Error generando PDF tras confirmación de orden: ${err.message}`);
    }

    const whatsappUrl = this.whatsappService.buildClickToChatUrl({
      phoneWhatsapp: result.order.customer.phoneWhatsapp,
      businessName: result.order.customer.businessName,
      officialNumber: result.officialNumber,
      subtotalGross: result.order.subtotalGross.toString(),
      vatAmount: result.order.vatAmount.toString(),
      totalAmount: result.order.totalAmount.toString(),
      paidAmount: result.order.paidAmount.toString(),
      customerResultingBalance: result.customerResultingBalance.toString(),
      publicPdfUrl,
    });

    return {
      status: 'PROCESSED',
      orderId: result.order.id,
      officialNumber: result.officialNumber,
      officialReceiptNumber: result.officialReceiptNumber,
      customerPreviousBalance: result.customerPreviousBalance.toString(),
      customerResultingBalance: result.customerResultingBalance.toString(),
      publicPdfUrl,
      whatsappClickToChatUrl: whatsappUrl,
      emailQueued: true,
    };
  }

  /**
   * Modifica directamente una Nota de Pedido confirmada manteniendo trazabilidad contable en Ledger
   */
  async updateOrder(orderId: string, editorId: string, dto: UpdateOrderDto) {
    const {
      normalizedItems,
      subtotalGross,
      vatRate,
      vatAmount,
      totalBonifiedValue,
      totalAmount,
    } = this.calculateTotals(dto.items, dto.vatRate);

    const updated = await this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.orderNote.findUnique({
          where: { id: orderId },
          include: { customer: true, seller: true, items: true },
        });

        if (!existing) {
          throw new NotFoundException('Nota de pedido no encontrada.');
        }
        if (existing.status === OrderStatus.CANCELLED) {
          throw new BadRequestException('No se puede editar una nota de pedido anulada.');
        }

        const lockedCustomer = await this.ledgerService.lockCustomerForUpdate(
          tx,
          existing.customerId,
        );

        const currentPaid = new Decimal(existing.paidAmount.toString());
        if (currentPaid.greaterThan(totalAmount)) {
          throw new BadRequestException(
            `El nuevo total (${totalAmount.toFixed(2)} €) es inferior al monto ya cobrado en esta nota (${currentPaid.toFixed(2)} €). Si necesita reducirlo más, anule la nota y emita una nueva.`,
          );
        }

        const oldTotal = new Decimal(existing.totalAmount.toString());
        const delta = totalAmount.minus(oldTotal);
        const newPending = totalAmount.minus(currentPaid);
        let finalBalance = lockedCustomer.currentBalance;

        if (!delta.isZero()) {
          const adjRes = await this.ledgerService.appendLedgerEntry(tx, {
            customerId: existing.customerId,
            entryType: delta.greaterThan(0)
              ? LedgerEntryType.DEBIT_ORDER_EDIT
              : LedgerEntryType.CREDIT_ORDER_EDIT,
            orderNoteId: existing.id,
            debit: delta.greaterThan(0) ? delta : 0,
            credit: delta.lessThan(0) ? delta.abs() : 0,
            description: `Modificación Nota ${existing.officialNumber} (${delta.greaterThan(0) ? '+' : ''}${delta.toFixed(2)} €)`,
            occurredAt: new Date(),
          });
          finalBalance = adjRes.resultingBalance;
        }

        // Reemplazar líneas (cascade limpia reviewItems de líneas eliminadas)
        await tx.orderNoteItem.deleteMany({ where: { orderNoteId: existing.id } });

        await tx.orderNoteItem.createMany({
          data: normalizedItems.map((it) => ({
            id: it.id,
            orderNoteId: existing.id,
            productId: it.productId || null,
            promotionId: it.promotionId || null,
            parentLineId: it.parentLineId || null,
            productSkuSnapshot: it.productSkuSnapshot,
            productNameSnapshot: it.productNameSnapshot,
            quantity: it.quantity,
            esBonificado: it.esBonificado,
            referenceUnitPrice: it.referenceUnitPrice,
            unitPrice: it.unitPrice,
            lineTotal: it.lineTotal,
            isCustomItem: Boolean(it.isCustomItem),
            customBrandHint: it.customBrandHint || null,
          })),
        });

        // Re-crear cuarentena para los ítems no catalogados presentes en la versión editada
        const customItems = normalizedItems.filter((it) => it.isCustomItem);
        for (const ci of customItems) {
          await tx.catalogReviewItem.create({
            data: {
              orderNoteId: existing.id,
              orderItemId: ci.id,
              requestedName: ci.productNameSnapshot,
              requestedBrand: ci.customBrandHint || null,
              soldPrice: ci.unitPrice,
              quantity: ci.quantity,
              sellerId: editorId,
              status: ReviewStatus.PENDING_REVIEW,
            },
          });
        }

        const newPaymentCondition = currentPaid.isZero()
          ? 'UNPAID_CC'
          : DecimalUtil.equals(currentPaid, totalAmount)
          ? 'PAID_FULL'
          : 'PARTIAL_PAYMENT';

        const order = await tx.orderNote.update({
          where: { id: existing.id },
          data: {
            paymentCondition: newPaymentCondition,
            subtotalGross,
            vatRate,
            vatAmount,
            totalBonifiedValue,
            totalAmount,
            pendingAmount: newPending,
            customerResultingBalance: finalBalance,
            notes: dto.notes !== undefined ? dto.notes : existing.notes,
          },
          include: {
            customer: true,
            seller: true,
            items: true,
          },
        });

        return order;
      },
      { isolationLevel: 'ReadCommitted', timeout: 10000 },
    );

    // Regenerar PDF actualizado
    try {
      const pdfPath = await this.pdfService.generateOrderPdf(this.buildPdfPayload(updated));
      await this.prisma.orderNote.update({
        where: { id: updated.id },
        data: { pdfFilePath: pdfPath },
      });
    } catch (err: any) {
      this.logger.error(`Error regenerando PDF tras editar orden ${orderId}: ${err.message}`);
    }

    return this.decorateOrderResponse(updated);
  }

  /**
   * Anula una Nota de Pedido conservando su numeración mensual correlativa y reversando el cargo en Ledger
   */
  async cancelOrder(orderId: string, reason?: string) {
    const cancelled = await this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.orderNote.findUnique({
          where: { id: orderId },
          include: { customer: true, seller: true, items: true },
        });

        if (!existing) {
          throw new NotFoundException('Nota de pedido no encontrada.');
        }
        if (existing.status === OrderStatus.CANCELLED) {
          throw new BadRequestException('Esta nota de pedido ya se encuentra anulada.');
        }

        const totalToReverse = new Decimal(existing.totalAmount.toString());
        const trimmedReason = reason?.trim() || 'Anulada por solicitud del usuario';

        const revRes = await this.ledgerService.appendLedgerEntry(tx, {
          customerId: existing.customerId,
          entryType: LedgerEntryType.CREDIT_ORDER_CANCELLATION,
          orderNoteId: existing.id,
          debit: 0,
          credit: totalToReverse,
          description: `Anulación Nota ${existing.officialNumber}: ${trimmedReason}`.slice(0, 250),
          occurredAt: new Date(),
        });

        // Descartar ítems de cuarentena pendientes de la nota anulada
        await tx.catalogReviewItem.updateMany({
          where: { orderNoteId: existing.id, status: ReviewStatus.PENDING_REVIEW },
          data: {
            status: ReviewStatus.DISMISSED,
            resolutionNotes: `Nota ${existing.officialNumber} anulada`,
          },
        });

        return tx.orderNote.update({
          where: { id: existing.id },
          data: {
            status: OrderStatus.CANCELLED,
            cancelledAt: new Date(),
            cancelReason: trimmedReason,
            customerResultingBalance: revRes.resultingBalance,
          },
          include: {
            customer: true,
            seller: true,
            items: true,
          },
        });
      },
      { isolationLevel: 'ReadCommitted', timeout: 10000 },
    );

    // Regenerar PDF con sello ANULADA
    try {
      const pdfPath = await this.pdfService.generateOrderPdf(this.buildPdfPayload(cancelled));
      await this.prisma.orderNote.update({
        where: { id: cancelled.id },
        data: { pdfFilePath: pdfPath },
      });
    } catch (err: any) {
      this.logger.error(`Error regenerando PDF ANULADA para orden ${orderId}: ${err.message}`);
    }

    return this.decorateOrderResponse(cancelled);
  }

  private decorateOrderResponse(order: any) {
    const baseUrl = process.env.PUBLIC_APP_URL || 'http://localhost';
    const publicPdfUrl = `${baseUrl}/api/v1/public/comprobantes/${order.publicToken}/pdf`;
    const whatsappClickToChatUrl = this.whatsappService.buildClickToChatUrl({
      phoneWhatsapp: order.customer?.phoneWhatsapp,
      businessName: order.customer?.businessName || 'Cliente',
      officialNumber: order.officialNumber,
      subtotalGross: order.subtotalGross.toString(),
      vatAmount: order.vatAmount.toString(),
      totalAmount: order.totalAmount.toString(),
      paidAmount: order.paidAmount.toString(),
      customerResultingBalance: order.customerResultingBalance.toString(),
      publicPdfUrl,
    });

    return {
      ...order,
      monthlySequence: this.extractMonthlySequence(order.officialNumber),
      publicPdfUrl,
      whatsappClickToChatUrl,
    };
  }

  /**
   * Listado mensual secuencial con totales del mes (incluye activas y anuladas para trazabilidad)
   */
  async findMonthlyOrders(params: {
    month?: string;
    status?: string;
    search?: string;
    customerId?: string;
  }) {
    const now = new Date();
    const targetMonth =
      params.month && /^\d{4}-\d{2}$/.test(params.month)
        ? params.month
        : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    const [yearStr, monthStr] = targetMonth.split('-');
    const year = parseInt(yearStr, 10);
    const monthIndex = parseInt(monthStr, 10) - 1;

    const startDate = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
    const endDate = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0));

    const where: any = {
      createdOfflineAt: {
        gte: startDate,
        lt: endDate,
      },
    };

    if (params.customerId) {
      where.customerId = params.customerId;
    }

    if (params.status === 'CONFIRMED' || params.status === 'CANCELLED') {
      where.status = params.status;
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { officialNumber: { contains: q, mode: 'insensitive' } },
        { tempCode: { contains: q, mode: 'insensitive' } },
        { notes: { contains: q, mode: 'insensitive' } },
        { customer: { businessName: { contains: q, mode: 'insensitive' } } },
        { customer: { code: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const orders = await this.prisma.orderNote.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            code: true,
            businessName: true,
            contactName: true,
            email: true,
            phoneWhatsapp: true,
            taxId: true,
            address: true,
            city: true,
            currentBalance: true,
          },
        },
        seller: { select: { id: true, fullName: true, devicePrefix: true } },
        items: true,
      },
      orderBy: [{ createdOfflineAt: 'desc' }, { officialNumber: 'desc' }],
    });

    let activeOrders = 0;
    let cancelledOrders = 0;
    let subtotalGross = new Decimal(0);
    let vatAmount = new Decimal(0);
    let totalAmount = new Decimal(0);
    let paidAmount = new Decimal(0);
    let pendingAmount = new Decimal(0);
    let totalBonifiedValue = new Decimal(0);

    for (const o of orders) {
      if (o.status === OrderStatus.CANCELLED) {
        cancelledOrders++;
      } else {
        activeOrders++;
        subtotalGross = subtotalGross.plus(o.subtotalGross.toString());
        vatAmount = vatAmount.plus(o.vatAmount.toString());
        totalAmount = totalAmount.plus(o.totalAmount.toString());
        paidAmount = paidAmount.plus(o.paidAmount.toString());
        pendingAmount = pendingAmount.plus(o.pendingAmount.toString());
        totalBonifiedValue = totalBonifiedValue.plus(o.totalBonifiedValue.toString());
      }
    }

    return {
      month: targetMonth,
      summary: {
        totalOrders: orders.length,
        activeOrders,
        cancelledOrders,
        subtotalGross: subtotalGross.toFixed(2),
        vatAmount: vatAmount.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        paidAmount: paidAmount.toFixed(2),
        pendingAmount: pendingAmount.toFixed(2),
        totalBonifiedValue: totalBonifiedValue.toFixed(2),
      },
      orders: orders.map((o) => this.decorateOrderResponse(o)),
    };
  }

  async getOrGeneratePdfPath(orderId: string): Promise<{ filePath: string; officialNumber: string }> {
    const order = await this.prisma.orderNote.findUnique({
      where: { id: orderId },
      include: { customer: true, seller: true, items: true },
    });

    if (!order) {
      throw new NotFoundException('Nota de pedido no encontrada.');
    }

    let filePath = order.pdfFilePath;
    if (!filePath || !fs.existsSync(filePath)) {
      filePath = await this.pdfService.generateOrderPdf(this.buildPdfPayload(order));
      await this.prisma.orderNote.update({
        where: { id: order.id },
        data: { pdfFilePath: filePath },
      });
    }

    return { filePath, officialNumber: order.officialNumber };
  }

  async findAll(customerId?: string) {
    const orders = await this.prisma.orderNote.findMany({
      where: customerId ? { customerId } : {},
      include: {
        customer: {
          select: {
            id: true,
            code: true,
            businessName: true,
            phoneWhatsapp: true,
            email: true,
          },
        },
        seller: { select: { id: true, fullName: true, devicePrefix: true } },
        items: true,
      },
      orderBy: { createdOfflineAt: 'desc' },
      take: 200,
    });
    return orders.map((o) => this.decorateOrderResponse(o));
  }

  async findOne(id: string) {
    const order = await this.prisma.orderNote.findUnique({
      where: { id },
      include: {
        customer: true,
        seller: true,
        items: true,
        payments: true,
      },
    });
    if (!order) return null;
    return this.decorateOrderResponse(order);
  }
}
