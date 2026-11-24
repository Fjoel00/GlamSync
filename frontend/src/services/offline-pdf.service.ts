import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { LocalOrder, LocalCustomer } from '../db/dexie.db';

export class OfflinePdfService {
  static generateOrderPdfUrl(order: LocalOrder, customer?: LocalCustomer): string {
    const doc = new jsPDF();

    // 1. Encabezado Oficial AlmeriaBeauty
    doc.setFillColor(20, 20, 22);
    doc.rect(14, 10, 182, 22, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('ALMERIABEAUTY', 20, 20);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text('Avda. Sabinar, 358 • Local 4 • Roquetas de Mar, Almería • Tel: +34 667 85 69 80', 20, 27);

    // 2. Título de Documento y Correlativo
    doc.setTextColor(20, 20, 22);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    const docTitle = order.officialNumber
      ? `ALBARÁN OFICIAL: ${order.officialNumber}`
      : `ALBARÁN PROVISIONAL: ${order.tempCode} (GUARDADO EN TABLET)`;
    doc.text(docTitle, 14, 39);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Fecha Emisión: ${new Date(order.createdOfflineAt).toLocaleString('es-ES')}`, 14, 45);

    // 3. Bloque de Datos del Salón / Cliente
    doc.setFillColor(248, 250, 252);
    doc.rect(14, 50, 182, 26, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.rect(14, 50, 182, 26, 'S');

    doc.setTextColor(32, 41, 56);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'bold');
    doc.text('DATOS DEL SALÓN / CLIENTE', 18, 56);
    doc.setFont('helvetica', 'normal');
    doc.text(`Salón / Razón Social: ${customer?.businessName || 'Cliente'} (${customer?.code || '-'})`, 18, 62);
    doc.text(`Dirección: ${customer?.address || '-'}, ${customer?.city || 'Almería'} | Tel: ${customer?.phoneWhatsapp || '-'}`, 18, 68);
    doc.text(`N.I.F./C.I.F.: ${customer?.taxId || '-'} | Forma de Pago: ${customer?.paymentTerm || 'Cuenta Corriente'}`, 18, 74);

    // 4. Tabla de Renglones Oficiales: Venta | Bonif. | Código | Concepto | Precio U. | Total
    const tableRows = order.items.map((it) => {
      const isBonif = it.esBonificado;
      return [
        isBonif ? '-' : String(it.quantity),
        isBonif ? String(it.quantity) : '-',
        it.productSkuSnapshot,
        isBonif ? `[🎁 BONIFICADO 3+3] ${it.productNameSnapshot}` : it.productNameSnapshot,
        isBonif ? '0,00 €' : `${Number(it.unitPrice).toFixed(2)} €`,
        isBonif ? '0,00 €' : `${Number(it.lineTotal).toFixed(2)} €`,
      ];
    });

    autoTable(doc, {
      startY: 81,
      head: [['Venta', 'Bonif.', 'Código', 'Concepto / Producto', 'Precio U.', 'Total']],
      body: tableRows,
      theme: 'grid',
      headStyles: { fillColor: [20, 20, 22], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: [32, 41, 56] },
      alternateRowStyles: { fillColor: [250, 250, 251] },
      columnStyles: {
        0: { cellWidth: 16, halign: 'center' },
        1: { cellWidth: 16, halign: 'center' },
        2: { cellWidth: 26 },
        3: { cellWidth: 74 },
        4: { cellWidth: 24, halign: 'right' },
        5: { cellWidth: 26, halign: 'right' },
      },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 8;

    // 5. Caja de Totales y Saldo en Cuenta Corriente
    doc.setFillColor(248, 250, 252);
    doc.rect(105, finalY - 4, 91, 46, 'F');
    doc.setDrawColor(226, 232, 240);
    doc.rect(105, finalY - 4, 91, 46, 'S');

    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Subtotal Mercadería:', 110, finalY + 2);
    doc.text(`${Number(order.subtotalGross).toFixed(2)} €`, 190, finalY + 2, { align: 'right' });

    doc.setTextColor(22, 163, 106);
    doc.text('Mercadería Bonificada:', 110, finalY + 8);
    doc.text(`+${Number(order.totalBonifiedValue).toFixed(2)} €`, 190, finalY + 8, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(32, 41, 56);
    doc.text('TOTAL ESTE ALBARÁN:', 110, finalY + 16);
    doc.text(`${Number(order.totalAmount).toFixed(2)} €`, 190, finalY + 16, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(22, 163, 106);
    doc.text('Cobrado / Entrega en mano:', 110, finalY + 22);
    doc.text(`-${Number(order.paidAmount).toFixed(2)} €`, 190, finalY + 22, { align: 'right' });

    doc.setFillColor(20, 20, 22);
    doc.rect(106, finalY + 26, 89, 14, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text('SALDO TOTAL ACUMULADO:', 110, finalY + 34);
    doc.setTextColor(253, 186, 116);
    doc.setFontSize(9);
    doc.text(`${Number(order.customerResultingBalance).toFixed(2)} €`, 190, finalY + 34, { align: 'right' });

    const blob = doc.output('blob');
    return URL.createObjectURL(blob);
  }
}
