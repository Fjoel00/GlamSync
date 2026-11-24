import { Injectable, Logger } from '@nestjs/common';
import * as PDFDocument from 'pdfkit';
import * as fs from 'fs';
import * as path from 'path';
import { CurrencyUtil } from '../common/utils/currency.util';

export interface OrderPdfData {
  officialNumber: string;
  tempCode: string;
  createdOfflineAt: Date;
  sellerName: string;
  agentCode?: string;
  customer: {
    code: string;
    businessName: string;
    contactName?: string;
    taxId?: string;
    phoneWhatsapp?: string;
    address?: string;
    city?: string;
    zone?: string;
    postalCode?: string;
    province?: string;
    bankName?: string;
    bankAccount?: string;
    paymentTerm?: string;
  };
  items: Array<{
    sku: string;
    name: string;
    quantity: number;
    unitPrice: string | number;
    referenceUnitPrice: string | number;
    lineTotal: string | number;
    esBonificado: boolean;
  }>;
  subtotalGross: string | number;
  totalBonifiedValue: string | number;
  totalAmount: string | number;
  paidAmount: string | number;
  pendingAmount: string | number;
  customerPreviousBalance: string | number;
  customerResultingBalance: string | number;
  notes?: string;
}

@Injectable()
export class PdfService {
  private readonly logger = new Logger(PdfService.name);
  private readonly storageDir = process.env.PDF_STORAGE_PATH || path.join(process.cwd(), 'storage', 'pdfs');

  constructor() {
    if (!fs.existsSync(this.storageDir)) {
      fs.mkdirSync(this.storageDir, { recursive: true });
    }
  }

  async generateOrderPdf(data: OrderPdfData): Promise<string> {
    const filename = `${data.officialNumber}.pdf`;
    const filePath = path.join(this.storageDir, filename);

    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 30, size: 'A4' });
        const writeStream = fs.createWriteStream(filePath);

        doc.pipe(writeStream);

        // ==========================================
        // 1. ENCABEZADO CORPORATIVO OFICIAL
        // ==========================================
        // Logo Isotipo [AB]
        doc.roundedRect(30, 30, 36, 36, 4).fill('#141416');
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(14).text('AB', 30, 42, { width: 36, align: 'center' });

        // Nombre de Empresa y Domicilio Fiscal
        doc.fillColor('#141416').font('Helvetica-Bold').fontSize(18).text('Almeriabeauty', 74, 32);
        doc.font('Helvetica').fontSize(8).fillColor('#4B5563');
        doc.text('Avda. Sabinar, 358 • Local 4', 74, 52);
        doc.text('Roquetas de Mar, Almería • Tel: +34 667 85 69 80', 74, 62);
        doc.text('@almeriabeauty  •  www.almeriabeauty.com', 74, 72);

        // Cintillo de Marcas Oficiales Distribuidas
        doc.rect(260, 30, 305, 50).fill('#F8FAFC').stroke('#E2E8F0');
        doc.fillColor('#64748B').font('Helvetica-Bold').fontSize(6.5).text('DISTRIBUIDOR OFICIAL AUTORIZADO', 265, 35, { width: 295, align: 'center' });
        doc.font('Helvetica').fontSize(6).fillColor('#334155');
        doc.text('BaByliss PRO • MORFOSE • OSSION • LOVIEN • HAIRTECH • YUNSEY', 265, 47, { width: 295, align: 'center' });
        doc.text('ING PROFESSIONAL • BAC • PERFECT BEAUTY • LISAP • GIUBRA • JVONE', 265, 58, { width: 295, align: 'center' });
        doc.text('CREATIVE PROFESSIONAL • LIQUID GOLD • KYONE • ANEA TECHLINE', 265, 69, { width: 295, align: 'center' });

        // Línea divisoria
        doc.moveTo(30, 88).lineTo(565, 88).lineWidth(1).stroke('#CBD5E1');

        // ==========================================
        // 2. BLOQUE DE ALBARÁN Y CLIENTE (Idéntico a Boleta Física)
        // ==========================================
        const boxY = 94;
        doc.rect(30, boxY, 535, 96).fill('#FAFAFB').stroke('#CBD5E1');

        // Fila 1: Agente | Nº Pedido / Albarán | Fecha
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Agente:', 38, boxY + 8);
        doc.font('Helvetica-Bold').fontSize(11).fillColor('#E05A3F');
        doc.text(data.agentCode || '76', 75, boxY + 6);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Nº Pedido:', 150, boxY + 8);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A');
        doc.text(data.officialNumber, 200, boxY + 8);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Fecha:', 380, boxY + 8);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        const formattedDate = new Date(data.createdOfflineAt).toLocaleDateString('es-ES', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
        doc.text(formattedDate, 415, boxY + 8);

        // Fila 2: Zona | Nombre / Salón
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Zona:', 38, boxY + 23);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.zone || 'Almería / Poniente', 70, boxY + 23);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Nombre:', 200, boxY + 23);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A');
        doc.text(data.customer.businessName, 245, boxY + 22, { width: 310, ellipsis: true });

        // Fila 3: Banco | Teléfono | N.I.F. / C.I.F.
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Banco:', 38, boxY + 38);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.bankName || 'Banco Santander', 72, boxY + 38);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Teléfono:', 200, boxY + 38);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.phoneWhatsapp || '-', 245, boxY + 38);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('N.I.F. / C.I.F.:', 380, boxY + 38);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.taxId || '-', 435, boxY + 38);

        // Fila 4: Domicilio | Localidad | C. Postal | Provincia
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Domicilio:', 38, boxY + 53);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.address || '-', 85, boxY + 53, { width: 170, ellipsis: true });

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Localidad:', 260, boxY + 53);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.city || 'Almería', 305, boxY + 53);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('C.P.:', 390, boxY + 53);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.postalCode || '04001', 415, boxY + 53);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Provincia:', 465, boxY + 53);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.province || 'Almería', 510, boxY + 53);

        // Fila 5: Forma de pago | Nº Cuenta / IBAN | Cliente Nº
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Forma de pago:', 38, boxY + 70);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.paymentTerm || 'Cuenta Corriente', 105, boxY + 70);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Nº Cuenta / IBAN:', 230, boxY + 70);
        doc.font('Helvetica').fontSize(8).fillColor('#334155');
        doc.text(data.customer.bankAccount || 'ES00 **** **** **** ****', 315, boxY + 70);

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416');
        doc.text('Cliente Nº:', 465, boxY + 70);
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#E05A3F');
        doc.text(data.customer.code, 515, boxY + 70);

        // ==========================================
        // 3. TABLA DE RENGLONES (Formato Albarán Oficial)
        // Columnas: Venta | Bonif. | Código | Concepto | Precio Unid. | Total
        // ==========================================
        let y = boxY + 106;
        doc.rect(30, y, 535, 18).fill('#141416');
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
        doc.text('Venta', 35, y + 5, { width: 35, align: 'center' });
        doc.text('Bonif.', 75, y + 5, { width: 35, align: 'center' });
        doc.text('Código', 115, y + 5, { width: 65, align: 'left' });
        doc.text('Concepto / Producto', 185, y + 5, { width: 220, align: 'left' });
        doc.text('Precio Unid.', 410, y + 5, { width: 65, align: 'right' });
        doc.text('Total', 485, y + 5, { width: 70, align: 'right' });

        y += 20;
        doc.font('Helvetica').fontSize(8);

        for (let i = 0; i < data.items.length; i++) {
          const item = data.items[i];
          const isBonif = item.esBonificado;

          // Paginación si se acerca al pie
          if (y > 670) {
            doc.addPage();
            y = 40;
            doc.rect(30, y, 535, 18).fill('#141416');
            doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
            doc.text('Venta', 35, y + 5, { width: 35, align: 'center' });
            doc.text('Bonif.', 75, y + 5, { width: 35, align: 'center' });
            doc.text('Código', 115, y + 5, { width: 65, align: 'left' });
            doc.text('Concepto / Producto', 185, y + 5, { width: 220, align: 'left' });
            doc.text('Precio Unid.', 410, y + 5, { width: 65, align: 'right' });
            doc.text('Total', 485, y + 5, { width: 70, align: 'right' });
            y += 20;
            doc.font('Helvetica').fontSize(8);
          }

          if (isBonif) {
            // Renglón Bonificado (Fondo verde tenue)
            doc.rect(30, y - 2, 535, 18).fill('#F0FDF4');
            doc.fillColor('#15803D').font('Helvetica-Bold');
            doc.text('-', 35, y + 3, { width: 35, align: 'center' });
            doc.text(String(item.quantity), 75, y + 3, { width: 35, align: 'center' });
            doc.font('Helvetica').fillColor('#64748B').text(item.sku, 115, y + 3, { width: 65 });
            doc.font('Helvetica-Bold').fillColor('#15803D').text(`[🎁 BONIFICADO 3+3] ${item.name}`, 185, y + 3, { width: 220, ellipsis: true });
            doc.font('Helvetica').fillColor('#15803D').text('0,00 €', 410, y + 3, { width: 65, align: 'right' });
            doc.font('Helvetica-Bold').fillColor('#15803D').text('0,00 €', 485, y + 3, { width: 70, align: 'right' });
          } else {
            // Renglón de Venta Estándar
            if (i % 2 === 1) {
              doc.rect(30, y - 2, 535, 18).fill('#FAFAFB');
            }
            doc.fillColor('#0F172A');
            doc.font('Helvetica-Bold').text(String(item.quantity), 35, y + 3, { width: 35, align: 'center' });
            doc.font('Helvetica').fillColor('#94A3B8').text('-', 75, y + 3, { width: 35, align: 'center' });
            doc.fillColor('#475569').text(item.sku, 115, y + 3, { width: 65 });
            doc.fillColor('#0F172A').text(item.name, 185, y + 3, { width: 220, ellipsis: true });
            doc.text(CurrencyUtil.formatEUR(item.unitPrice), 410, y + 3, { width: 65, align: 'right' });
            doc.font('Helvetica-Bold').text(CurrencyUtil.formatEUR(item.lineTotal), 485, y + 3, { width: 70, align: 'right' });
          }

          y += 19;
          doc.moveTo(30, y - 2).lineTo(565, y - 2).lineWidth(0.5).stroke('#E2E8F0');
        }

        // ==========================================
        // 4. TOTALES Y ESTADO DE CUENTA CORRIENTE
        // ==========================================
        y = Math.max(y + 8, 540);
        const totalsY = y;

        // Caja Izquierda: Observaciones y Firma de Recepción
        doc.rect(30, totalsY, 260, 140).fill('#FAFAFB').stroke('#CBD5E1');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#141416').text('OBSERVACIONES:', 38, totalsY + 8);
        doc.font('Helvetica').fontSize(7.5).fillColor('#475569');
        doc.text(data.notes || 'Comprobante de entrega mercantil sujeto a revisión de albarán.', 38, totalsY + 20, { width: 244 });

        doc.moveTo(45, totalsY + 105).lineTo(275, totalsY + 105).lineWidth(0.8).stroke('#94A3B8');
        doc.font('Helvetica-Bold').fontSize(7).fillColor('#64748B').text('RECIBÍ / FIRMA Y CONFORME DEL CLIENTE', 45, totalsY + 110, { width: 230, align: 'center' });

        // Caja Derecha: Desglose Económico y Cuentas Corrientes (Euros)
        doc.rect(305, totalsY, 260, 140).fill('#FFFFFF').stroke('#141416');
        doc.rect(305, totalsY, 260, 18).fill('#141416');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text('RESUMEN DE LIQUIDACIÓN Y SALDOS', 315, totalsY + 5);

        let rowY = totalsY + 24;
        doc.font('Helvetica').fontSize(8).fillColor('#475569');
        doc.text('Subtotal Mercadería Vendida:', 315, rowY);
        doc.font('Helvetica-Bold').fillColor('#0F172A').text(CurrencyUtil.formatEUR(data.subtotalGross), 450, rowY, { width: 105, align: 'right' });

        rowY += 15;
        doc.font('Helvetica').fillColor('#15803D').text('Valor Mercadería Bonificada (Regalo):', 315, rowY);
        doc.font('Helvetica-Bold').text(`+${CurrencyUtil.formatEUR(data.totalBonifiedValue)}`, 450, rowY, { width: 105, align: 'right' });

        rowY += 16;
        doc.rect(310, rowY - 2, 250, 17).fill('#F1F5F9');
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A').text('TOTAL ESTE ALBARÁN:', 315, rowY + 2);
        doc.text(CurrencyUtil.formatEUR(data.totalAmount), 450, rowY + 2, { width: 105, align: 'right' });

        rowY += 19;
        doc.font('Helvetica').fontSize(8).fillColor('#16A34A').text('Entrega / Cobro en Mano:', 315, rowY);
        doc.font('Helvetica-Bold').text(`-${CurrencyUtil.formatEUR(data.paidAmount)}`, 450, rowY, { width: 105, align: 'right' });

        rowY += 15;
        doc.font('Helvetica').fontSize(8).fillColor('#64748B').text('Saldo Pendiente Este Pedido:', 315, rowY);
        doc.font('Helvetica').fillColor('#0F172A').text(CurrencyUtil.formatEUR(data.pendingAmount), 450, rowY, { width: 105, align: 'right' });

        rowY += 15;
        doc.font('Helvetica').fontSize(8).fillColor('#64748B').text('Saldo Anterior Cliente:', 315, rowY);
        doc.font('Helvetica').fillColor('#0F172A').text(CurrencyUtil.formatEUR(data.customerPreviousBalance), 450, rowY, { width: 105, align: 'right' });

        rowY += 16;
        // Saldo Total Acumulado Deudor (High Contrast Brand Box)
        doc.rect(310, rowY - 2, 250, 20).fill('#141416');
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#FFFFFF').text('NUEVO SALDO TOTAL ACUMULADO:', 315, rowY + 4);
        doc.fillColor('#FDBA74').fontSize(10).text(CurrencyUtil.formatEUR(data.customerResultingBalance), 440, rowY + 3, { width: 115, align: 'right' });

        // ==========================================
        // 5. PIE DE PÁGINA
        // ==========================================
        doc.font('Helvetica').fontSize(6.5).fillColor('#94A3B8');
        doc.text(
          'Documento mercantil de entrega. No válido como factura fiscal definitiva a menos que sea expresamente canjeado. AlmeriaBeauty Profesionales.',
          30,
          795,
          { width: 535, align: 'center' },
        );

        doc.end();

        writeStream.on('finish', () => {
          this.logger.log(`PDF Albarán Oficial generado exitosamente en: ${filePath}`);
          resolve(filePath);
        });

        writeStream.on('error', (err) => {
          reject(err);
        });
      } catch (error) {
        reject(error);
      }
    });
  }
}
