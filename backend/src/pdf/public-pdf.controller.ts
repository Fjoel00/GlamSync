import { Controller, Get, Param, Res, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { PdfService } from './pdf.service';
import * as fs from 'fs';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('public/comprobantes')
export class PublicPdfController {
  private readonly logger = new Logger(PublicPdfController.name);

  constructor(
    private prisma: PrismaService,
    private pdfService: PdfService,
  ) {}

  @Get(':token/pdf')
  async getPdf(@Param('token') token: string, @Res() res: Response) {
    if (!UUID_V4_RE.test(token)) {
      throw new BadRequestException('Enlace de comprobante inválido.');
    }

    const order = await this.prisma.orderNote.findUnique({
      where: { publicToken: token },
      include: {
        customer: true,
        seller: true,
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Comprobante no encontrado o enlace inválido.');
    }

    let filePath = order.pdfFilePath;

    if (!filePath || !fs.existsSync(filePath)) {
      this.logger.log(`Regenerando PDF para albarán ${order.officialNumber}...`);
      filePath = await this.pdfService.generateOrderPdf({
        officialNumber: order.officialNumber,
        tempCode: order.tempCode,
        status: order.status,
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
        items: order.items.map((it) => ({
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
      });

      await this.prisma.orderNote.update({
        where: { id: order.id },
        data: { pdfFilePath: filePath },
      });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="AlmeriaBeauty_${order.officialNumber}.pdf"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  }
}
