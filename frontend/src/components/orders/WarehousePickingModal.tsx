import React, { useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { X, Truck, Printer, Calendar, PackageCheck } from 'lucide-react';

interface WarehousePickingModalProps {
  monthLabel: string;
  orders: any[];
  onClose: () => void;
}

export const WarehousePickingModal: React.FC<WarehousePickingModalProps> = ({
  monthLabel,
  orders,
  onClose,
}) => {
  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'CANCELLED'),
    [orders],
  );

  // Rango opcional de fechas dentro del mes (ej. pedidos de la semana para cargar la furgoneta el viernes)
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const filteredOrders = useMemo(() => {
    return activeOrders.filter((o) => {
      const day = (o.createdOfflineAt || '').slice(0, 10);
      if (fromDate && day < fromDate) return false;
      if (toDate && day > toDate) return false;
      return true;
    });
  }, [activeOrders, fromDate, toDate]);

  const pickingRows = useMemo(() => {
    const map = new Map<
      string,
      {
        sku: string;
        name: string;
        soldQty: number;
        bonifQty: number;
        totalQty: number;
        salons: Set<string>;
      }
    >();

    for (const ord of filteredOrders) {
      const salonName = ord.customer?.businessName || 'Salón';
      for (const it of ord.items || []) {
        const sku = it.productSkuSnapshot || 'SIN-SKU';
        const cleanName = (it.productNameSnapshot || '').replace(/\s*\(BONIFICADO\)\s*/gi, '').trim();
        const key = `${sku}__${cleanName}`;
        const entry = map.get(key) || {
          sku,
          name: cleanName,
          soldQty: 0,
          bonifQty: 0,
          totalQty: 0,
          salons: new Set<string>(),
        };
        const qty = Number(it.quantity || 0);
        if (it.esBonificado) entry.bonifQty += qty;
        else entry.soldQty += qty;
        entry.totalQty += qty;
        entry.salons.add(salonName);
        map.set(key, entry);
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => a.sku.localeCompare(b.sku) || b.totalQty - a.totalQty,
    );
  }, [filteredOrders]);

  const totals = useMemo(
    () =>
      pickingRows.reduce(
        (acc, r) => ({
          sold: acc.sold + r.soldQty,
          bonif: acc.bonif + r.bonifQty,
          total: acc.total + r.totalQty,
        }),
        { sold: 0, bonif: 0, total: 0 },
      ),
    [pickingRows],
  );

  const handlePrintPdf = () => {
    const doc = new jsPDF();
    doc.setFillColor(26, 39, 62);
    doc.rect(14, 10, 182, 18, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('ALMERIABEAUTY — HOJA DE CARGA / PREPARACIÓN (PICKING)', 105, 18, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    const periodText =
      fromDate || toDate
        ? `Rango: ${fromDate || 'Inicio'} a ${toDate || 'Fin'} (${filteredOrders.length} notas activas)`
        : `Período: ${monthLabel} (${filteredOrders.length} notas activas)`;
    doc.text(periodText, 105, 24, { align: 'center' });

    autoTable(doc, {
      startY: 33,
      head: [['OK', 'SKU', 'Producto', 'Venta', 'Bonif.', 'TOTAL CARGAR']],
      body: pickingRows.map((r) => [
        '[  ]',
        r.sku,
        r.name,
        String(r.soldQty),
        String(r.bonifQty),
        String(r.totalQty),
      ]),
      foot: [['', '', 'TOTAL UNIDADES FÍSICAS A PREPARAR', String(totals.sold), String(totals.bonif), String(totals.total)]],
      theme: 'grid',
      headStyles: { fillColor: [16, 132, 116], textColor: [255, 255, 255], fontSize: 8 },
      footStyles: { fillColor: [26, 39, 62], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 8, textColor: [26, 39, 62] },
      columnStyles: {
        0: { cellWidth: 12, halign: 'center' },
        1: { cellWidth: 28 },
        2: { cellWidth: 88 },
        3: { cellWidth: 16, halign: 'right' },
        4: { cellWidth: 16, halign: 'right' },
        5: { cellWidth: 22, halign: 'right', fontStyle: 'bold' },
      },
    });

    const url = URL.createObjectURL(doc.output('blob'));
    window.open(url, '_blank');
  };

  return (
    <div className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-surface rounded-2xl shadow-floating max-w-4xl w-full border border-border overflow-hidden flex flex-col max-h-[92vh]">
        <div className="bg-ink-primary text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-coral-500 text-white flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Hoja de Carga y Preparación (Picking)</h2>
              <p className="text-xs text-slate-300">
                Total físico de unidades a sacar de almacén (Venta + Bonificados 3+3) para preparar la ruta.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-300 hover:text-white rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filtro rápido de fechas dentro del mes */}
        <div className="p-4 border-b border-border bg-canvas flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Calendar className="w-4 h-4 text-coral-600" />
            <span className="font-bold text-ink-secondary">Filtrar fechas:</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="h-9 px-2.5 bg-surface border border-border rounded-lg font-mono text-xs text-ink-primary"
            />
            <span className="text-ink-muted">a</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-9 px-2.5 bg-surface border border-border rounded-lg font-mono text-xs text-ink-primary"
            />
            {(fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setFromDate('');
                  setToDate('');
                }}
                className="text-xs font-bold text-coral-600 hover:underline px-1"
              >
                Todo el mes
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-ink-secondary bg-surface px-3 py-1.5 rounded-lg border border-border">
              {filteredOrders.length} notas · {totals.total} uds totales
            </span>
            <button
              type="button"
              disabled={pickingRows.length === 0}
              onClick={handlePrintPdf}
              className="h-9 px-4 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-40"
            >
              <Printer className="w-4 h-4" />
              <span>Imprimir / PDF Carga</span>
            </button>
          </div>
        </div>

        {/* Tabla consolidada de mercancía a preparar */}
        <div className="flex-1 overflow-y-auto">
          {pickingRows.length === 0 ? (
            <div className="py-16 text-center text-ink-muted">
              <PackageCheck className="w-10 h-10 mx-auto mb-2 text-ink-muted/40" />
              <p className="font-bold text-sm text-ink-primary">Sin productos por preparar en este rango</p>
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-canvas border-b border-border text-[10px] font-bold uppercase text-ink-muted">
                <tr>
                  <th className="py-2.5 px-4">SKU</th>
                  <th className="py-2.5 px-4">Producto</th>
                  <th className="py-2.5 px-3 text-right">Venta</th>
                  <th className="py-2.5 px-3 text-right">Bonif. 3+3</th>
                  <th className="py-2.5 px-4 text-right text-coral-700">Total Físico</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {pickingRows.map((row) => (
                  <tr key={`${row.sku}-${row.name}`} className="hover:bg-canvas/70">
                    <td className="py-2.5 px-4 font-mono font-bold text-ink-secondary">{row.sku}</td>
                    <td className="py-2.5 px-4">
                      <strong className="text-ink-primary block">{row.name}</strong>
                      <span className="text-[10px] text-ink-muted">
                        Para: {Array.from(row.salons).slice(0, 3).join(', ')}
                        {row.salons.size > 3 ? ` +${row.salons.size - 3}` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-ink-primary">{row.soldQty}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-safe">{row.bonifQty}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-black text-base text-coral-700">
                      {row.totalQty}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-ink-primary text-white font-bold">
                <tr>
                  <td colSpan={2} className="py-3 px-4 uppercase text-[11px]">
                    Total Mercadería a Cargar ({pickingRows.length} referencias)
                  </td>
                  <td className="py-3 px-3 text-right font-mono">{totals.sold}</td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-300">{totals.bonif}</td>
                  <td className="py-3 px-4 text-right font-mono text-base text-amber-300">{totals.total}</td>
                </tr>
              </tfoot>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
