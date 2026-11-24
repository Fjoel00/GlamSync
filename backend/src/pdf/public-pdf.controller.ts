import { Controller, Get, Param, Res, NotFoundException, Logger } from '@nestjs/common';
import { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { PdfService } from './pdf.service';
import * as fs from 'fs';

@Controller('public/comprobantes')
export class PublicPdfController {
  private readonly logger = new Logger(PublicPdfController.name);

  constructor(
    private prisma: PrismaService,
    private pdfService: PdfService,
  ) {}

  @Get(':token/pdf')
  async getPdf(@Param('token') token: string, @Res() res: Response) {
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

    // Si el archivo no existe en disco, regenerarlo
    if (!filePath || !fs.existsSync(filePath)) {
      this.logger.log(`Regenerando PDF para albarán ${order.officialNumber}...`);
      filePath = await this.pdfService.generateOrderPdf({
        officialNumber: order.officialNumber,
        tempCode: order.tempCode,
        createdOfflineAt: order.createdOfflineAt,
        sellerName: order.seller.fullName,
        customer: {
          code: order.customer.code,
          businessName: order.customer.businessName,
          contactName: order.customer.contactName,
          taxId: order.customer.taxId,
          phoneWhatsapp: order.customer.phoneWhatsapp,
          address: order.customer.address,
          city: order.customer.city,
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

    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);
  }
}
