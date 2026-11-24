import { Injectable, BadRequestException, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../ledger/ledger.service';
import { PdfService } from '../pdf/pdf.service';
import { EmailService } from '../notifications/email.service';
import { WhatsappService } from '../notifications/whatsapp.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { DecimalUtil } from '../common/utils/decimal.util';
import { LedgerEntryType, OrderStatus, ReviewStatus } from '@prisma/client';
import Decimal from 'decimal.js';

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

    // 2. Verificar existencia del cliente antes de iniciar la transacción
    const customer = await this.prisma.customer.findUnique({
      where: { id: dto.customerId },
      select: { id: true, businessName: true },
    });
    if (!customer) {
      throw new NotFoundException(`El cliente con ID ${dto.customerId} no fue encontrado.`);
    }

    // 3. Validaciones matemáticas estrictas y recálculo determinístico en Backend
    if (!dto.items || dto.items.length === 0) {
      throw new BadRequestException('La nota de pedido debe incluir al menos un producto.');
    }

    let calculatedSubtotalGross = new Decimal(0);
    let calculatedBonifiedValue = new Decimal(0);
    let calculatedTotal = new Decimal(0);

    for (const item of dto.items) {
      if (item.quantity <= 0) {
        throw new BadRequestException(`Cantidad inválida (${item.quantity}) para el ítem ${item.productNameSnapshot}`);
      }

      const qty = new Decimal(item.quantity);
      const unitPrice = DecimalUtil.round(item.unitPrice);
      const refPrice = DecimalUtil.round(item.referenceUnitPrice);

      if (item.esBonificado) {
        if (!DecimalUtil.equals(unitPrice, 0) || !DecimalUtil.equals(item.lineTotal, 0)) {
          throw new BadRequestException(`El ítem bonificado '${item.productNameSnapshot}' debe tener precio unitario y total de línea en 0,00 €`);
        }
        calculatedBonifiedValue = calculatedBonifiedValue.plus(refPrice.times(qty));
      } else {
        const lineTotal = DecimalUtil.round(unitPrice.times(qty));
        calculatedSubtotalGross = calculatedSubtotalGross.plus(lineTotal);
        calculatedTotal = calculatedTotal.plus(lineTotal);
      }
    }

    calculatedSubtotalGross = DecimalUtil.round(calculatedSubtotalGross);
    calculatedBonifiedValue = DecimalUtil.round(calculatedBonifiedValue);
    calculatedTotal = DecimalUtil.round(calculatedTotal);

    const paidAmount = DecimalUtil.round(dto.paidAmount);
    if (paidAmount.isNegative() || paidAmount.greaterThan(calculatedTotal)) {
      throw new BadRequestException('El monto abonado no puede ser negativo ni superior al total de la nota.');
    }

    const pendingAmount = calculatedTotal.minus(paidAmount);

    // 4. Ejecución Transaccional Atómica con Row Locks
    const result = await this.prisma.$transaction(
      async (tx) => {
        // Bloquear fila del cliente para garantizar lectura limpia de saldo
        const lockedCustomer = await this.ledgerService.lockCustomerForUpdate(tx, dto.customerId);
        const previousBalance = lockedCustomer.currentBalance;

        // Obtener correlativo oficial para el albarán
        const officialNumber = await this.ledgerService.getNextOfficialNumber(tx, 'ALBARAN');

        // Detectar si hubo drift de precios contra el catálogo actual
        const productIds = dto.items.map((i) => i.productId).filter((id): id is string => Boolean(id));
        const dbProducts = productIds.length > 0 
          ? await tx.product.findMany({ where: { id: { in: productIds } } })
          : [];
        const productMap = new Map(dbProducts.map((p) => [p.id, p]));

        let hasPriceDrift = false;
        for (const item of dto.items) {
          if (item.productId) {
            const dbProd = productMap.get(item.productId);
            if (dbProd && !item.esBonificado && !item.promotionId) {
              if (!DecimalUtil.equals(dbProd.basePrice, item.referenceUnitPrice)) {
                hasPriceDrift = true;
              }
            }
          }
        }

        // Crear la Nota de Pedido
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
            subtotalGross: calculatedSubtotalGross,
            totalBonifiedValue: calculatedBonifiedValue,
            totalAmount: calculatedTotal,
            paidAmount,
            pendingAmount,
            customerPreviousBalance: previousBalance,
            customerResultingBalance: previousBalance, // Se actualizará al final
            hasPriceDrift,
            notes: dto.notes,
            createdOfflineAt: new Date(dto.createdOfflineAt),
            items: {
              create: dto.items.map((it) => ({
                id: it.id,
                productId: it.productId || null,
                promotionId: it.promotionId || null,
                parentLineId: it.parentLineId || null,
                productSkuSnapshot: it.productSkuSnapshot,
                productNameSnapshot: it.productNameSnapshot,
                quantity: it.quantity,
                esBonificado: it.esBonificado,
                referenceUnitPrice: DecimalUtil.round(it.referenceUnitPrice),
                unitPrice: DecimalUtil.round(it.unitPrice),
                lineTotal: DecimalUtil.round(it.lineTotal),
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

        // Registrar ítems no catalogados en la Cola de Cuarentena (CatalogReviewItem)
        const customItems = dto.items.filter((it) => it.isCustomItem);
        for (const ci of customItems) {
          await tx.catalogReviewItem.create({
            data: {
              orderNoteId: order.id,
              orderItemId: ci.id,
              requestedName: ci.productNameSnapshot,
              requestedBrand: ci.customBrandHint || null,
              soldPrice: DecimalUtil.round(ci.unitPrice),
              quantity: ci.quantity,
              sellerId,
              status: ReviewStatus.PENDING_REVIEW,
            },
          });
        }

        // Asiento en Ledger: Cargo total de la orden (DEBIT_ORDER)
        const debitRes = await this.ledgerService.appendLedgerEntry(tx, {
          customerId: dto.customerId,
          entryType: LedgerEntryType.DEBIT_ORDER,
          orderNoteId: order.id,
          debit: calculatedTotal,
          credit: 0,
          description: `Nota de Pedido ${officialNumber}`,
          occurredAt: new Date(dto.createdOfflineAt),
        });

        let finalBalance = debitRes.resultingBalance;
        let officialReceiptNumber: string | null = null;

        // Si abonó en el momento (pago total o parcial)
        if (paidAmount.greaterThan(0) && dto.initialPayment) {
          officialReceiptNumber = await this.ledgerService.getNextOfficialNumber(tx, 'RECIBO');

          const payment = await tx.payment.create({
            data: {
              id: dto.initialPayment.id,
              idempotencyKey: dto.initialPayment.id, // UUID v4 válido
              tempCode: dto.initialPayment.tempCode,
              officialReceiptNumber,
              customerId: dto.customerId,
              sellerId,
              orderNoteId: order.id,
              amount: paidAmount,
              paymentMethod: dto.initialPayment.paymentMethod,
              reference: dto.initialPayment.reference,
              notes: `Pago inicial registrado en Nota ${officialNumber}`,
              createdOfflineAt: new Date(dto.createdOfflineAt),
            },
          });

          // Asiento en Ledger: Abono del pago inicial (CREDIT_INITIAL_PAYMENT)
          const creditRes = await this.ledgerService.appendLedgerEntry(tx, {
            customerId: dto.customerId,
            entryType: LedgerEntryType.CREDIT_INITIAL_PAYMENT,
            orderNoteId: order.id,
            paymentId: payment.id,
            debit: 0,
            credit: paidAmount,
            description: `Abono inicial ${officialReceiptNumber} (${dto.initialPayment.paymentMethod})`,
            occurredAt: new Date(dto.createdOfflineAt),
          });

          finalBalance = creditRes.resultingBalance;
        }

        // Actualizar saldo resultante final en la orden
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

    // 4. Post-Commit Transaccional: Generación de PDF y Notificaciones
    const baseUrl = process.env.PUBLIC_APP_URL || 'http://localhost';
    const publicPdfUrl = `${baseUrl}/api/v1/public/comprobantes/${result.order.publicToken}/pdf`;

    try {
      const pdfPath = await this.pdfService.generateOrderPdf({
        officialNumber: result.officialNumber,
        tempCode: result.order.tempCode,
        createdOfflineAt: result.order.createdOfflineAt,
        sellerName: result.order.seller.fullName,
        agentCode: result.order.seller.devicePrefix,
        customer: {
          code: result.order.customer.code,
          businessName: result.order.customer.businessName,
          contactName: result.order.customer.contactName || undefined,
          taxId: result.order.customer.taxId || undefined,
          phoneWhatsapp: result.order.customer.phoneWhatsapp || undefined,
          address: result.order.customer.address || undefined,
          city: result.order.customer.city || undefined,
          zone: result.order.customer.zone || undefined,
          postalCode: result.order.customer.postalCode || undefined,
          province: result.order.customer.province || undefined,
          bankName: result.order.customer.bankName || undefined,
          bankAccount: result.order.customer.bankAccount || undefined,
          paymentTerm: result.order.customer.paymentTerm || undefined,
        },
        items: result.order.items.map((it) => ({
          sku: it.productSkuSnapshot,
          name: it.productNameSnapshot,
          quantity: it.quantity,
          unitPrice: it.unitPrice.toString(),
          referenceUnitPrice: it.referenceUnitPrice.toString(),
          lineTotal: it.lineTotal.toString(),
          esBonificado: it.esBonificado,
        })),
        subtotalGross: result.order.subtotalGross.toString(),
        totalBonifiedValue: result.order.totalBonifiedValue.toString(),
        totalAmount: result.order.totalAmount.toString(),
        paidAmount: result.order.paidAmount.toString(),
        pendingAmount: result.order.pendingAmount.toString(),
        customerPreviousBalance: result.customerPreviousBalance.toString(),
        customerResultingBalance: result.customerResultingBalance.toString(),
        notes: result.order.notes,
      });

      await this.prisma.orderNote.update({
        where: { id: result.order.id },
        data: { pdfFilePath: pdfPath },
      });

      // Disparar email en background sin bloquear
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

  async findAll(customerId?: string) {
    return this.prisma.orderNote.findMany({
      where: customerId ? { customerId } : {},
      include: {
        customer: { select: { id: true, code: true, businessName: true, phoneWhatsapp: true } },
        seller: { select: { id: true, fullName: true, devicePrefix: true } },
        items: true,
      },
      orderBy: { createdOfflineAt: 'desc' },
      take: 100,
    });
  }

  async findOne(id: string) {
    return this.prisma.orderNote.findUnique({
      where: { id },
      include: {
        customer: true,
        seller: true,
        items: true,
        payments: true,
      },
    });
  }
}
