import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { LocalOrder, LocalCustomer } from '../db/dexie.db';

export class OfflinePdfService {
  static generateOrderPdfUrl(order: LocalOrder, customer?: LocalCustomer): string {
    const doc = new jsPDF();
    const isCancelled = order.status === 'CANCELLED';
    const vatRateNum = order.vatRate !== undefined ? Number(order.vatRate) : 21;
    const vatAmountNum =
      order.vatAmount !== undefined
        ? Number(order.vatAmount)
        : Number(((Number(order.subtotalGross || 0) * vatRateNum) / 100).toFixed(2));

    // 1. Encabezado limpio (simétrico al talonario en papel)
    doc.setFillColor(16, 132, 116);
    doc.roundedRect(14, 10, 12, 12, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');
    doc.text('AB', 20, 18, { align: 'center' });

    doc.setTextColor(26, 39, 62);
    doc.setFontSize(15);
    doc.text('Almeriabeauty', 30, 16);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(95, 113, 122);
    doc.text('Avda. Sabinar, 358 • Local 4 • Roquetas de Mar, Almería • Tel: +34 667 85 69 80', 30, 22);

    // Bloque derecho: Nº secuencial de nota
    doc.setFillColor(isCancelled ? 254 : 245, isCancelled ? 242 : 248, isCancelled ? 242 : 247);
    doc.setDrawColor(isCancelled ? 220 : 197, isCancelled ? 38 : 217, isCancelled ? 38 : 212);
    doc.rect(136, 10, 60, 16, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(isCancelled ? 185 : 11, isCancelled ? 28 : 113, isCancelled ? 28 : 100);
    doc.text(isCancelled ? 'NOTA ANULADA' : 'NOTA DE PEDIDO / ALBARÁN', 166, 15, { align: 'center' });
    doc.setFontSize(10);
    doc.setTextColor(isCancelled ? 153 : 26, isCancelled ? 27 : 39, isCancelled ? 27 : 62);
    doc.text(order.officialNumber || order.tempCode, 166, 22, { align: 'center' });

    let blockY = 30;
    if (isCancelled) {
      doc.setFillColor(220, 38, 38);
      doc.rect(14, blockY, 182, 8, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(8);
      doc.text(
        `DOCUMENTO ANULADO${order.cancelReason ? ` — Motivo: ${order.cancelReason}` : ''}`,
        105,
        blockY + 5.5,
        { align: 'center' },
      );
      blockY += 11;
    }

    // 2. Bloque de Datos del Salón / Cliente
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, blockY, 182, 27, 'FD');

    doc.setTextColor(26, 39, 62);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text(`Salón / Cliente: ${customer?.businessName || 'Cliente'} (${customer?.code || '—'})`, 18, blockY + 6);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Fecha: ${new Date(order.createdOfflineAt).toLocaleString('es-ES')}  |  N.I.F./C.I.F.: ${customer?.taxId || '—'}`,
      18,
      blockY + 12,
    );
    doc.text(
      `Dirección: ${customer?.address || '—'}${customer?.city ? `, ${customer.city}` : ''}`,
      18,
      blockY + 18,
    );
    doc.text(
      `Teléfono: ${customer?.phoneWhatsapp || '—'}  |  Contacto: ${customer?.contactName || '—'}`,
      18,
      blockY + 24,
    );

    // 3. Tabla de Renglones
    const tableRows = order.items.map((it) => {
      const isBonif = it.esBonificado;
      return [
        isBonif ? '-' : String(it.quantity),
        isBonif ? String(it.quantity) : '-',
        it.productSkuSnapshot,
        isBonif ? `[BONIF. 3+3] ${it.productNameSnapshot}` : it.productNameSnapshot,
        isBonif ? '0,00 €' : `${Number(it.unitPrice).toFixed(2)} €`,
        isBonif ? '0,00 €' : `${Number(it.lineTotal).toFixed(2)} €`,
      ];
    });

    autoTable(doc, {
      startY: blockY + 31,
      head: [['Venta', 'Bonif.', 'Código', 'Concepto / Producto', 'Precio Ud.', 'Importe']],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [26, 39, 62], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: [26, 39, 62] },
      alternateRowStyles: { fillColor: [250, 250, 251] },
      columnStyles: {
        0: { cellWidth: 15, halign: 'center' },
        1: { cellWidth: 15, halign: 'center' },
        2: { cellWidth: 26 },
        3: { cellWidth: 76 },
        4: { cellWidth: 24, halign: 'right' },
        5: { cellWidth: 26, halign: 'right' },
      },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 8;

    // 4. Observaciones + Caja de Liquidación (Base + IVA 21% + Total + Saldo)
    doc.setFillColor(250, 250, 251);
    doc.setDrawColor(203, 213, 225);
    doc.rect(14, finalY - 3, 86, 54, 'FD');
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(26, 39, 62);
    doc.text('OBSERVACIONES:', 18, finalY + 3);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(95, 113, 122);
    doc.text(order.notes || 'Copia de entrega de mercadería para control del salón.', 18, finalY + 9, { maxWidth: 78 });
    doc.line(20, finalY + 41, 94, finalY + 41);
    doc.setFontSize(7);
    doc.text('RECIBÍ / FIRMA Y CONFORME DEL SALÓN', 57, finalY + 46, { align: 'center' });

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(26, 39, 62);
    doc.rect(104, finalY - 3, 92, 54, 'FD');

    doc.setFontSize(8);
    doc.setTextColor(95, 113, 122);
    doc.text('Base Imponible:', 109, finalY + 3);
    doc.setTextColor(26, 39, 62);
    doc.setFont('helvetica', 'bold');
    doc.text(`${Number(order.subtotalGross).toFixed(2)} €`, 191, finalY + 3, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(95, 113, 122);
    doc.text(`IVA (${vatRateNum.toFixed(0)}%):`, 109, finalY + 9);
    doc.setTextColor(26, 39, 62);
    doc.setFont('helvetica', 'bold');
    doc.text(`${vatAmountNum.toFixed(2)} €`, 191, finalY + 9, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(11, 113, 100);
    doc.text('Mercadería Bonificada 3+3:', 109, finalY + 15);
    doc.setFont('helvetica', 'bold');
    doc.text(`+${Number(order.totalBonifiedValue).toFixed(2)} €`, 191, finalY + 15, { align: 'right' });

    doc.setFillColor(234, 245, 242);
    doc.rect(106, finalY + 18, 88, 8, 'F');
    doc.setFontSize(9);
    doc.setTextColor(26, 39, 62);
    doc.text('TOTAL ALBARÁN (IVA incl.):', 109, finalY + 23.5);
    doc.setTextColor(11, 113, 100);
    doc.text(`${Number(order.totalAmount).toFixed(2)} €`, 191, finalY + 23.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(22, 163, 106);
    doc.text('Entrega / Cobro en mano:', 109, finalY + 31);
    doc.setFont('helvetica', 'bold');
    doc.text(`-${Number(order.paidAmount).toFixed(2)} €`, 191, finalY + 31, { align: 'right' });

    doc.setFillColor(isCancelled ? 153 : 26, isCancelled ? 27 : 39, isCancelled ? 27 : 62);
    doc.rect(106, finalY + 36, 88, 12, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(7.5);
    doc.text(isCancelled ? 'ANULADA — SALDO ACTUAL:' : 'SALDO TOTAL ACUMULADO:', 109, finalY + 43.5);
    doc.setTextColor(253, 230, 138);
    doc.setFontSize(9);
    doc.text(`${Number(order.customerResultingBalance).toFixed(2)} €`, 191, finalY + 43.5, { align: 'right' });

    // Pie de página legal
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(138, 157, 161);
    doc.text(
      'NOTA DE PEDIDO / ALBARÁN DE ENTREGA — Copia de control sin valor como factura fiscal. AlmeriaBeauty.',
      105,
      288,
      { align: 'center' },
    );

    const blob = doc.output('blob');
    return URL.createObjectURL(blob);
  }
}
