import { Injectable, Logger } from '@nestjs/common';
import * as PDFDocument from 'pdfkit';
import * as fs from 'fs';
import * as path from 'path';
import { CurrencyUtil } from '../common/utils/currency.util';

export interface OrderPdfData {
  officialNumber: string;
  tempCode: string;
  status?: 'CONFIRMED' | 'CANCELLED';
  cancelledAt?: Date;
  cancelReason?: string;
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
  vatRate?: string | number;
  vatAmount?: string | number;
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
    const isCancelled = data.status === 'CANCELLED';
    const vatRateNum = data.vatRate !== undefined ? Number(data.vatRate) : 21;
    const vatAmountNum = data.vatAmount !== undefined ? Number(data.vatAmount) : 0;

    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({ margin: 30, size: 'A4' });
        const writeStream = fs.createWriteStream(filePath);

        doc.pipe(writeStream);

        // ==========================================
        // 1. ENCABEZADO SIMPLE (SIMÉTRICO A TALONARIO EN PAPEL)
        // ==========================================
        doc.roundedRect(30, 28, 36, 36, 5).fill('#108474');
        doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(14).text('AB', 30, 40, { width: 36, align: 'center' });

        doc.fillColor('#1A273E').font('Helvetica-Bold').fontSize(17).text('Almeriabeauty', 74, 29);
        doc.font('Helvetica').fontSize(8).fillColor('#4B5563');
        doc.text('Avda. Sabinar, 358 • Local 4 • Roquetas de Mar, Almería', 74, 48);
        doc.text('Tel: +34 667 85 69 80  •  www.almeriabeauty.es  •  @almeriabeauty', 74, 58);

        // Bloque derecho: Tipo de documento y número secuencial
        doc.rect(365, 28, 200, 44).fill(isCancelled ? '#FEF2F2' : '#F5F8F7').stroke(isCancelled ? '#DC2626' : '#C5D9D4');
        doc.fillColor(isCancelled ? '#B91C1C' : '#0B7164').font('Helvetica-Bold').fontSize(8).text(
          isCancelled ? 'NOTA DE PEDIDO — ANULADA' : 'NOTA DE PEDIDO / ALBARÁN',
          370,
          34,
          { width: 190, align: 'center' },
        );
        doc.fillColor(isCancelled ? '#991B1B' : '#1A273E').font('Helvetica-Bold').fontSize(13).text(
          data.officialNumber,
          370,
          47,
          { width: 190, align: 'center' },
        );

        // Banner rojo visible si está anulada
        if (isCancelled) {
          doc.rect(30, 77, 535, 18).fill('#DC2626');
          doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8.5).text(
            `DOCUMENTO ANULADO${data.cancelReason ? ` — Motivo: ${data.cancelReason}` : ''}`,
            36,
            82,
            { width: 523, align: 'center', ellipsis: true },
          );
        }

        // ==========================================
        // 2. BLOQUE DE DATOS DEL SALÓN (ESTILO PAPEL CARBÓN)
        // ==========================================
        const boxY = isCancelled ? 101 : 80;
        doc.rect(30, boxY, 535, 76).fill('#FAFAFB').stroke('#CBD5E1');

        const formattedDate = new Date(data.createdOfflineAt).toLocaleDateString('es-ES', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });

        // Fila 1: Fecha | Agente | Cliente Nº
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1A273E').text('Fecha:', 38, boxY + 8);
        doc.font('Helvetica').fillColor('#334155').text(formattedDate, 72, boxY + 8);

        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Agente:', 235, boxY + 8);
        doc.font('Helvetica-Bold').fillColor('#0B7164').text(`${data.agentCode || '—'} · ${data.sellerName}`, 272, boxY + 8, { width: 165, ellipsis: true });

        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Cliente Nº:', 445, boxY + 8);
        doc.font('Helvetica-Bold').fillColor('#1A273E').text(data.customer.code || '—', 495, boxY + 8);

        // Fila 2: Salón / Nombre | NIF/CIF
        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Salón / Cliente:', 38, boxY + 24);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A').text(data.customer.businessName, 105, boxY + 23, { width: 290, ellipsis: true });

        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1A273E').text('N.I.F. / C.I.F.:', 405, boxY + 24);
        doc.font('Helvetica').fillColor('#334155').text(data.customer.taxId || '—', 465, boxY + 24);

        // Fila 3: Dirección | Localidad / C.P.
        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Domicilio:', 38, boxY + 41);
        doc.font('Helvetica').fillColor('#334155').text(data.customer.address || '—', 84, boxY + 41, { width: 215, ellipsis: true });

        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Localidad:', 305, boxY + 41);
        const locationParts = [data.customer.postalCode, data.customer.city, data.customer.province].filter(Boolean);
        doc.font('Helvetica').fillColor('#334155').text(locationParts.join(' · ') || '—', 352, boxY + 41, { width: 205, ellipsis: true });

        // Fila 4: Teléfono | Forma de pago | Contacto
        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Teléfono:', 38, boxY + 57);
        doc.font('Helvetica').fillColor('#334155').text(data.customer.phoneWhatsapp || '—', 84, boxY + 57);

        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Contacto:', 215, boxY + 57);
        doc.font('Helvetica').fillColor('#334155').text(data.customer.contactName || '—', 260, boxY + 57, { width: 135, ellipsis: true });

        doc.font('Helvetica-Bold').fillColor('#1A273E').text('Forma pago:', 405, boxY + 57);
        doc.font('Helvetica').fillColor('#334155').text(data.customer.paymentTerm || '—', 462, boxY + 57, { width: 96, ellipsis: true });

        // ==========================================
        // 3. TABLA DE ARTÍCULOS (Venta | Bonif. | Código | Concepto | Precio | Importe)
        // ==========================================
        const drawTableHeader = (startY: number) => {
          doc.rect(30, startY, 535, 18).fill('#1A273E');
          doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
          doc.text('Venta', 34, startY + 5, { width: 34, align: 'center' });
          doc.text('Bonif.', 72, startY + 5, { width: 34, align: 'center' });
          doc.text('Código', 110, startY + 5, { width: 68, align: 'left' });
          doc.text('Concepto / Producto', 182, startY + 5, { width: 222, align: 'left' });
          doc.text('Precio Ud.', 408, startY + 5, { width: 68, align: 'right' });
          doc.text('Importe', 482, startY + 5, { width: 76, align: 'right' });
        };

        let y = boxY + 86;
        drawTableHeader(y);
        y += 20;
        doc.font('Helvetica').fontSize(8);

        for (let i = 0; i < data.items.length; i++) {
          const item = data.items[i];
          const isBonif = item.esBonificado;

          if (y > 655) {
            doc.addPage();
            y = 40;
            drawTableHeader(y);
            y += 20;
            doc.font('Helvetica').fontSize(8);
          }

          if (isBonif) {
            doc.rect(30, y - 2, 535, 18).fill('#EAF8F1');
            doc.fillColor('#0B7164').font('Helvetica-Bold');
            doc.text('-', 34, y + 3, { width: 34, align: 'center' });
            doc.text(String(item.quantity), 72, y + 3, { width: 34, align: 'center' });
            doc.font('Helvetica').fillColor('#5F717A').text(item.sku, 110, y + 3, { width: 68, ellipsis: true });
            doc.font('Helvetica-Bold').fillColor('#0B7164').text(`[BONIF. 3+3] ${item.name}`, 182, y + 3, { width: 222, ellipsis: true });
            doc.font('Helvetica').fillColor('#0B7164').text('0,00 €', 408, y + 3, { width: 68, align: 'right' });
            doc.font('Helvetica-Bold').fillColor('#0B7164').text('0,00 €', 482, y + 3, { width: 76, align: 'right' });
          } else {
            if (i % 2 === 1) {
              doc.rect(30, y - 2, 535, 18).fill('#FAFAFB');
            }
            doc.fillColor('#1A273E');
            doc.font('Helvetica-Bold').text(String(item.quantity), 34, y + 3, { width: 34, align: 'center' });
            doc.font('Helvetica').fillColor('#94A3B8').text('-', 72, y + 3, { width: 34, align: 'center' });
            doc.fillColor('#5F717A').text(item.sku, 110, y + 3, { width: 68, ellipsis: true });
            doc.fillColor('#1A273E').text(item.name, 182, y + 3, { width: 222, ellipsis: true });
            doc.text(CurrencyUtil.formatEUR(item.unitPrice), 408, y + 3, { width: 68, align: 'right' });
            doc.font('Helvetica-Bold').text(CurrencyUtil.formatEUR(item.lineTotal), 482, y + 3, { width: 76, align: 'right' });
          }

          y += 19;
          doc.moveTo(30, y - 2).lineTo(565, y - 2).lineWidth(0.5).stroke('#E2E8F0');
        }

        // ==========================================
        // 4. PIE DE TOTALES (BASE IMPONIBLE + IVA 21% + TOTAL + SALDO)
        // ==========================================
        if (y > 610) {
          doc.addPage();
          y = 50;
        }
        const totalsY = Math.max(y + 10, 560);

        // Izquierda: Observaciones y Firma
        doc.rect(30, totalsY, 260, 152).fill('#FAFAFB').stroke('#CBD5E1');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#1A273E').text('OBSERVACIONES:', 38, totalsY + 8);
        doc.font('Helvetica').fontSize(7.5).fillColor('#475569');
        doc.text(
          data.notes || 'Copia de entrega de mercadería para control del salón.',
          38,
          totalsY + 21,
          { width: 244 },
        );

        doc.moveTo(45, totalsY + 118).lineTo(275, totalsY + 118).lineWidth(0.8).stroke('#94A3B8');
        doc.font('Helvetica-Bold').fontSize(7).fillColor('#64748B').text(
          'RECIBÍ / FIRMA Y CONFORME DEL SALÓN',
          45,
          totalsY + 124,
          { width: 230, align: 'center' },
        );

        // Derecha: Desglose Base + IVA 21% + Total + Cuenta Corriente
        doc.rect(305, totalsY, 260, 152).fill('#FFFFFF').stroke('#1A273E');
        doc.rect(305, totalsY, 260, 18).fill('#1A273E');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(
          'LIQUIDACIÓN Y ESTADO DE CUENTA',
          315,
          totalsY + 5,
        );

        let rowY = totalsY + 24;
        doc.font('Helvetica').fontSize(8).fillColor('#475569').text('Base Imponible:', 315, rowY);
        doc.font('Helvetica-Bold').fillColor('#1A273E').text(CurrencyUtil.formatEUR(data.subtotalGross), 450, rowY, { width: 105, align: 'right' });

        rowY += 14;
        doc.font('Helvetica').fillColor('#475569').text(`IVA (${vatRateNum.toFixed(0)}%):`, 315, rowY);
        doc.font('Helvetica-Bold').fillColor('#1A273E').text(CurrencyUtil.formatEUR(vatAmountNum), 450, rowY, { width: 105, align: 'right' });

        rowY += 14;
        doc.font('Helvetica').fillColor('#0B7164').text('Valor Bonificado 3+3 (Regalo):', 315, rowY);
        doc.font('Helvetica-Bold').text(`+${CurrencyUtil.formatEUR(data.totalBonifiedValue)}`, 450, rowY, { width: 105, align: 'right' });

        rowY += 15;
        doc.rect(310, rowY - 2, 250, 18).fill('#EAF5F2');
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#1A273E').text('TOTAL ALBARÁN (IVA incl.):', 315, rowY + 3);
        doc.fillColor('#0B7164').text(CurrencyUtil.formatEUR(data.totalAmount), 450, rowY + 3, { width: 105, align: 'right' });

        rowY += 20;
        doc.font('Helvetica').fontSize(8).fillColor('#16A36A').text('Entrega / Cobro en Mano:', 315, rowY);
        doc.font('Helvetica-Bold').text(`-${CurrencyUtil.formatEUR(data.paidAmount)}`, 450, rowY, { width: 105, align: 'right' });

        rowY += 14;
        doc.font('Helvetica').fontSize(8).fillColor('#64748B').text('Saldo Anterior Cliente:', 315, rowY);
        doc.font('Helvetica').fillColor('#1A273E').text(CurrencyUtil.formatEUR(data.customerPreviousBalance), 450, rowY, { width: 105, align: 'right' });

        rowY += 16;
        doc.rect(310, rowY - 2, 250, 20).fill(isCancelled ? '#991B1B' : '#1A273E');
        doc.font('Helvetica-Bold').fontSize(8).fillColor('#FFFFFF').text(
          isCancelled ? 'NOTA ANULADA — SALDO ACTUAL:' : 'NUEVO SALDO TOTAL ACUMULADO:',
          315,
          rowY + 4,
        );
        doc.fillColor('#FDE68A').fontSize(9.5).text(CurrencyUtil.formatEUR(data.customerResultingBalance), 445, rowY + 3, { width: 110, align: 'right' });

        // ==========================================
        // 5. PIE DE PÁGINA (AVISO LEGAL CLARO)
        // ==========================================
        doc.font('Helvetica').fontSize(6.5).fillColor('#64748B');
        doc.text(
          'NOTA DE PEDIDO / ALBARÁN DE ENTREGA — Copia de control mercantil sin valor como factura fiscal. La factura oficial se emite por separado. AlmeriaBeauty.',
          30,
          795,
          { width: 535, align: 'center' },
        );

        doc.end();

        writeStream.on('finish', () => {
          this.logger.log(`PDF generado en: ${filePath}`);
          resolve(filePath);
        });

        writeStream.on('error', (err) => reject(err));
      } catch (error) {
        reject(error);
      }
    });
  }
}
