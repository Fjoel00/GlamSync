import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import Decimal from 'decimal.js';
import { db, LocalProduct } from '../../db/dexie.db';
import { ApiClient } from '../../services/api.client';
import { SyncManager } from '../../sync/sync-manager';
import {
  X,
  Plus,
  Minus,
  Trash2,
  Gift,
  Search,
  Save,
  AlertCircle,
  PlusCircle,
} from 'lucide-react';

interface EditableLine {
  id: string;
  productId?: string | null;
  promotionId?: string | null;
  parentLineId?: string | null;
  productSkuSnapshot: string;
  productNameSnapshot: string;
  quantity: number;
  esBonificado: boolean;
  referenceUnitPrice: string;
  unitPrice: string;
  isCustomItem?: boolean;
  customBrandHint?: string | null;
}

interface EditOrderModalProps {
  order: any;
  onSaved: (updatedOrder: any) => void;
  onClose: () => void;
}

export const EditOrderModal: React.FC<EditOrderModalProps> = ({ order, onSaved, onClose }) => {
  const products = useLiveQuery(() => db.products.toArray(), [], []);
  const [lines, setLines] = useState<EditableLine[]>(() =>
    (order.items || []).map((it: any) => ({
      id: it.id || crypto.randomUUID(),
      productId: it.productId || null,
      promotionId: it.promotionId || null,
      parentLineId: it.parentLineId || null,
      productSkuSnapshot: it.productSkuSnapshot,
      productNameSnapshot: it.productNameSnapshot,
      quantity: Number(it.quantity),
      esBonificado: Boolean(it.esBonificado),
      referenceUnitPrice: new Decimal(it.referenceUnitPrice || 0).toFixed(2),
      unitPrice: it.esBonificado ? '0.00' : new Decimal(it.unitPrice || 0).toFixed(2),
      isCustomItem: Boolean(it.isCustomItem),
      customBrandHint: it.customBrandHint || null,
    })),
  );

  const [notes, setNotes] = useState<string>(order.notes || '');
  const [vatRate] = useState<string>(new Decimal(order.vatRate ?? 21).toFixed(2));
  const [productSearch, setProductSearch] = useState('');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customBrand, setCustomBrand] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const matchingProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    return (products || [])
      .filter(
        (p) =>
          p.isActive &&
          (p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.brand.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [products, productSearch]);

  const totals = useMemo(() => {
    let base = new Decimal(0);
    let bonif = new Decimal(0);
    for (const l of lines) {
      if (l.esBonificado) {
        bonif = bonif.plus(new Decimal(l.referenceUnitPrice || 0).times(l.quantity));
      } else {
        base = base.plus(new Decimal(l.unitPrice || 0).times(l.quantity));
      }
    }
    base = base.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const vat = base.times(vatRate).dividedBy(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const total = base.plus(vat).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const oldTotal = new Decimal(order.totalAmount || 0);
    const delta = total.minus(oldTotal);
    return { base, vat, total, bonif, delta };
  }, [lines, vatRate, order.totalAmount]);

  const handleAddCatalogProduct = (prod: LocalProduct) => {
    const price = new Decimal(prod.basePrice || 0).toFixed(2);
    setLines((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        productId: prod.id,
        promotionId: null,
        parentLineId: null,
        productSkuSnapshot: prod.sku,
        productNameSnapshot: prod.name,
        quantity: 1,
        esBonificado: false,
        referenceUnitPrice: price,
        unitPrice: price,
        isCustomItem: false,
      },
    ]);
    setProductSearch('');
  };

  const handleAddCustom = () => {
    const priceNum = Number(customPrice.replace(',', '.'));
    if (!customName.trim() || !Number.isFinite(priceNum) || priceNum < 0) return;
    const priceStr = new Decimal(priceNum).toFixed(2);
    setLines((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        productId: null,
        promotionId: null,
        parentLineId: null,
        productSkuSnapshot: 'NO-CATALOGADO',
        productNameSnapshot: customName.trim(),
        quantity: 1,
        esBonificado: false,
        referenceUnitPrice: priceStr,
        unitPrice: priceStr,
        isCustomItem: true,
        customBrandHint: customBrand.trim() || null,
      },
    ]);
    setCustomName('');
    setCustomBrand('');
    setCustomPrice('');
    setShowCustomForm(false);
  };

  const handleAddBonif = (parentLine: EditableLine) => {
    setLines((prev) => {
      const idx = prev.findIndex((l) => l.id === parentLine.id);
      const child: EditableLine = {
        id: crypto.randomUUID(),
        productId: parentLine.productId,
        promotionId: null,
        parentLineId: parentLine.id,
        productSkuSnapshot: parentLine.productSkuSnapshot,
        productNameSnapshot: `${parentLine.productNameSnapshot} (BONIFICADO)`,
        quantity: parentLine.quantity,
        esBonificado: true,
        referenceUnitPrice: parentLine.referenceUnitPrice,
        unitPrice: '0.00',
        isCustomItem: parentLine.isCustomItem,
        customBrandHint: parentLine.customBrandHint,
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, child);
      return copy;
    });
  };

  const handleSave = async () => {
    if (lines.length === 0) {
      setError('La nota debe tener al menos una línea. Si desea eliminarla por completo, use Anular.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const payload = {
        vatRate,
        notes: notes.trim(),
        items: lines.map((l) => {
          const unitPrice = l.esBonificado ? '0.00' : new Decimal(l.unitPrice || 0).toFixed(2);
          const lineTotal = l.esBonificado
            ? '0.00'
            : new Decimal(unitPrice).times(l.quantity).toDecimalPlaces(2).toFixed(2);
          return {
            id: l.id,
            productId: l.productId || undefined,
            promotionId: l.promotionId || undefined,
            parentLineId: l.parentLineId || undefined,
            productSkuSnapshot: l.productSkuSnapshot,
            productNameSnapshot: l.productNameSnapshot,
            quantity: l.quantity,
            esBonificado: l.esBonificado,
            referenceUnitPrice: l.referenceUnitPrice,
            unitPrice,
            lineTotal,
            isCustomItem: Boolean(l.isCustomItem),
            customBrandHint: l.customBrandHint || undefined,
          };
        }),
      };

      const updated = await ApiClient.patch(`/orders/${order.id}`, payload);
      SyncManager.syncBootstrap().catch(() => {});
      onSaved(updated);
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar la modificación del pedido.');
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-surface rounded-2xl shadow-floating max-w-3xl w-full border border-border overflow-hidden flex flex-col max-h-[92vh]">
        {/* Cabecera */}
        <div className="bg-ink-primary text-white px-5 py-4 flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-extrabold">
              Editar Nota de Pedido · <span className="font-mono text-coral-200">{order.officialNumber}</span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {order.customer?.businessName} ({order.customer?.code}) · El ajuste se reflejará automáticamente en el saldo y PDF.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-300 hover:text-white rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Buscador rápido para añadir productos */}
        <div className="p-4 border-b border-border bg-canvas space-y-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Añadir producto del catálogo (nombre, SKU o marca)..."
                className="w-full h-9 pl-9 pr-3 bg-surface border border-border rounded-xl text-xs font-medium text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="h-9 px-3 bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5 text-amber-600" />
              <span>No catalogado</span>
            </button>
          </div>

          {matchingProducts.length > 0 && (
            <div className="bg-surface border border-border rounded-xl divide-y divide-border max-h-44 overflow-y-auto shadow-card">
              {matchingProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleAddCatalogProduct(p)}
                  className="w-full px-3 py-2 text-left hover:bg-coral-50 flex items-center justify-between gap-2 text-xs transition"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] text-ink-muted mr-1.5">{p.sku}</span>
                    <strong className="text-ink-primary">{p.name}</strong>
                    <span className="text-[10px] text-coral-600 ml-1.5 font-bold">{p.brand}</span>
                  </div>
                  <span className="font-mono font-bold text-coral-600 shrink-0">
                    +{Number(p.basePrice).toFixed(2)} €
                  </span>
                </button>
              ))}
            </div>
          )}

          {showCustomForm && (
            <div className="bg-surface border border-amber-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="Nombre del producto..."
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="sm:col-span-2 h-9 px-2.5 bg-canvas border border-border rounded-lg text-xs"
              />
              <input
                type="text"
                placeholder="Marca (opc.)"
                value={customBrand}
                onChange={(e) => setCustomBrand(e.target.value)}
                className="h-9 px-2.5 bg-canvas border border-border rounded-lg text-xs"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Precio €"
                  value={customPrice}
                  onChange={(e) => setCustomPrice(e.target.value)}
                  className="flex-1 h-9 px-2 bg-canvas border border-border rounded-lg text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={handleAddCustom}
                  className="h-9 px-3 bg-coral-500 text-white rounded-lg text-xs font-bold"
                >
                  Añadir
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Lista editable de líneas */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {lines.map((line) => (
            <div
              key={line.id}
              className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2.5 ${
                line.esBonificado
                  ? 'bg-safe-bg/60 border-safe/30'
                  : 'bg-surface border-border'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] font-mono text-ink-muted font-bold">
                    {line.productSkuSnapshot}
                  </span>
                  {line.esBonificado && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-safe text-white">
                      BONIF. 3+3 (0,00 €)
                    </span>
                  )}
                  {line.isCustomItem && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                      NO CATALOGADO
                    </span>
                  )}
                </div>
                <p className="font-bold text-xs sm:text-sm text-ink-primary truncate mt-0.5">
                  {line.productNameSnapshot}
                </p>
              </div>

              {/* Precio editable (si no es bonificado) */}
              <div className="flex items-center gap-2">
                {!line.esBonificado ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={line.unitPrice}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLines((prev) =>
                          prev.map((l) => (l.id === line.id ? { ...l, unitPrice: val } : l)),
                        );
                      }}
                      className="w-20 h-8 px-2 bg-canvas border border-border rounded-lg font-mono text-xs font-bold text-ink-primary text-right focus:outline-none focus:ring-2 focus:ring-coral-500"
                      aria-label="Precio unitario sin IVA"
                    />
                    <span className="text-[11px] text-ink-muted">€</span>
                  </div>
                ) : (
                  <span className="text-xs font-mono font-bold text-safe w-20 text-right">0,00 €</span>
                )}

                {/* Cantidad */}
                <div className="flex items-center bg-canvas border border-border rounded-lg overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) =>
                        prev
                          .map((l) =>
                            l.id === line.id ? { ...l, quantity: Math.max(0, l.quantity - 1) } : l,
                          )
                          .filter((l) => l.quantity > 0),
                      )
                    }
                    className="w-7 h-8 flex items-center justify-center hover:bg-surface-muted"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-8 text-center font-mono text-xs font-bold">
                    {line.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) =>
                        prev.map((l) =>
                          l.id === line.id ? { ...l, quantity: l.quantity + 1 } : l,
                        ),
                      )
                    }
                    className="w-7 h-8 flex items-center justify-center hover:bg-surface-muted"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {!line.esBonificado && (
                  <button
                    type="button"
                    onClick={() => handleAddBonif(line)}
                    className="w-8 h-8 rounded-lg bg-safe-bg text-safe hover:bg-safe hover:text-white flex items-center justify-center transition"
                    title="Añadir línea bonificada 3+3"
                  >
                    <Gift className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    setLines((prev) =>
                      prev.filter((l) => l.id !== line.id && l.parentLineId !== line.id),
                    )
                  }
                  className="w-8 h-8 rounded-lg text-ink-muted hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition"
                  title="Quitar línea"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}

          {/* Observaciones */}
          <div className="pt-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-ink-secondary mb-1">
              Observaciones de la nota
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej: Modificado antes de ruta del viernes..."
              className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Pie con resumen Base + IVA + Delta */}
        <div className="p-4 bg-canvas border-t border-border space-y-3 shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            <div className="bg-surface p-2.5 rounded-xl border border-border">
              <span className="text-[10px] text-ink-muted block uppercase font-bold">Base Imponible</span>
              <span className="font-mono font-bold text-ink-primary">{totals.base.toFixed(2)} €</span>
            </div>
            <div className="bg-surface p-2.5 rounded-xl border border-border">
              <span className="text-[10px] text-ink-muted block uppercase font-bold">
                IVA ({Number(vatRate).toFixed(0)}%)
              </span>
              <span className="font-mono font-bold text-ink-primary">+{totals.vat.toFixed(2)} €</span>
            </div>
            <div className="bg-surface p-2.5 rounded-xl border border-coral-200">
              <span className="text-[10px] text-coral-600 block uppercase font-bold">Nuevo Total</span>
              <span className="font-mono font-black text-coral-700 text-sm">{totals.total.toFixed(2)} €</span>
            </div>
            <div className="bg-surface p-2.5 rounded-xl border border-border">
              <span className="text-[10px] text-ink-muted block uppercase font-bold">Ajuste Saldo</span>
              <span
                className={`font-mono font-bold ${
                  totals.delta.isZero()
                    ? 'text-ink-secondary'
                    : totals.delta.greaterThan(0)
                    ? 'text-amber-700'
                    : 'text-safe'
                }`}
              >
                {totals.delta.greaterThan(0) ? '+' : ''}
                {totals.delta.toFixed(2)} €
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="h-11 px-4 rounded-xl border border-border text-xs font-bold text-ink-secondary hover:bg-surface"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving || lines.length === 0}
              className="h-11 px-5 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold flex items-center gap-2 shadow-sm disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Guardando...' : 'Guardar Cambios en la Nota'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
