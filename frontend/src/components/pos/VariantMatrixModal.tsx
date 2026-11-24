import React, { useState, useMemo } from 'react';
import { LocalProduct } from '../../db/dexie.db';
import { X, Search, Plus, Minus, Check, Sparkles } from 'lucide-react';
import Decimal from 'decimal.js';

interface VariantMatrixModalProps {
  familyName: string;
  brand: string;
  variants: LocalProduct[];
  onAddMatrixShades: (entries: Array<{ product: LocalProduct; quantity: number }>) => void;
  onClose: () => void;
}

export const VariantMatrixModal: React.FC<VariantMatrixModalProps> = ({
  familyName,
  brand,
  variants,
  onAddMatrixShades,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  const filteredVariants = useMemo(() => {
    if (!search.trim()) return variants;
    const q = search.toLowerCase();
    return variants.filter(
      (v) =>
        v.name.toLowerCase().includes(q) ||
        (v.variantLabel && v.variantLabel.toLowerCase().includes(q)) ||
        v.sku.toLowerCase().includes(q),
    );
  }, [variants, search]);

  const handleUpdateQty = (productId: string, delta: number) => {
    setQuantities((prev) => {
      const current = prev[productId] || 0;
      const next = Math.max(0, current + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  };

  const handleSetExact = (productId: string, qty: number) => {
    setQuantities((prev) => {
      if (qty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: qty };
    });
  };

  const totalSelectedUnits = useMemo(() => {
    return Object.values(quantities).reduce((acc, q) => acc + q, 0);
  }, [quantities]);

  const totalEstimatedAmount = useMemo(() => {
    let sum = new Decimal(0);
    for (const [prodId, qty] of Object.entries(quantities)) {
      const prod = variants.find((v) => v.id === prodId);
      if (prod && qty > 0) {
        sum = sum.plus(new Decimal(prod.basePrice).times(qty));
      }
    }
    return sum.toFixed(2);
  }, [quantities, variants]);

  const handleConfirm = () => {
    const entries: Array<{ product: LocalProduct; quantity: number }> = [];
    for (const [prodId, qty] of Object.entries(quantities)) {
      const prod = variants.find((v) => v.id === prodId);
      if (prod && qty > 0) {
        entries.push({ product: prod, quantity: qty });
      }
    }
    if (entries.length > 0) {
      onAddMatrixShades(entries);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-obsidian/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="bg-surface rounded-2xl max-w-4xl w-full h-[90vh] shadow-floating border border-border flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Cabecera del Modal */}
        <div className="px-5 py-4 border-b border-border bg-canvas flex items-center justify-between shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-coral-50 text-coral-600 border border-coral-200 uppercase">
                {brand}
              </span>
              <h2 className="font-extrabold text-base text-ink-primary tracking-tight">
                Matriz de Tonos: {familyName}
              </h2>
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              {variants.length} tonos/variantes disponibles para selección masiva en cajas o unidades
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-ink-muted hover:text-ink-primary hover:bg-surface rounded-xl transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de Filtro Rápido */}
        <div className="p-3 bg-surface border-b border-border shrink-0 flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por número de tono, reflejo o nombre (ej. 7.1, ceniza, 5.0)..."
              className="w-full h-9 pl-9 pr-3 bg-canvas border border-border rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
            />
          </div>
          {search && (
            <button
              onClick={() => setSearch('')}
              className="text-xs font-semibold text-coral-500 hover:underline px-2"
            >
              Limpiar
            </button>
          )}
        </div>

        {/* Grilla Táctil de Tonos / Variantes */}
        <div className="flex-1 overflow-y-auto p-4 bg-canvas">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {filteredVariants.map((variant) => {
              const currentQty = quantities[variant.id] || 0;
              const isSelected = currentQty > 0;

              return (
                <div
                  key={variant.id}
                  className={`p-3 rounded-xl border transition flex flex-col justify-between ${
                    isSelected
                      ? 'bg-surface border-coral-500 shadow-sm ring-1 ring-coral-500/20'
                      : 'bg-surface border-border hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-coral-600 bg-coral-50 px-1.5 py-0.2 rounded">
                          {variant.sku}
                        </span>
                        {variant.format && (
                          <span className="text-[10px] text-ink-muted font-medium">{variant.format}</span>
                        )}
                      </div>
                      <h4 className="font-bold text-xs text-ink-primary leading-tight mt-1 truncate">
                        {variant.name}
                      </h4>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-mono text-xs font-bold text-ink-primary">
                        {Number(variant.basePrice).toFixed(2)} €
                      </span>
                    </div>
                  </div>

                  {/* Controles de Selección Táctil */}
                  <div className="flex items-center justify-between pt-2 border-t border-border/60">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(variant.id, -1)}
                        disabled={currentQty === 0}
                        className="w-7 h-7 rounded-lg bg-canvas border border-border text-ink-secondary hover:bg-surface-muted flex items-center justify-center disabled:opacity-30 active:scale-95 transition"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-8 text-center font-mono text-xs font-extrabold text-ink-primary">
                        {currentQty}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(variant.id, 1)}
                        className="w-7 h-7 rounded-lg bg-canvas border border-border text-ink-primary hover:bg-surface-muted flex items-center justify-center active:scale-95 transition"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Botones de lote estándar de salón (+3, +6, +12) */}
                    <div className="flex items-center gap-1">
                      {[3, 6, 12].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleUpdateQty(variant.id, preset)}
                          className="px-1.5 py-1 text-[10px] font-bold font-mono rounded bg-canvas border border-border hover:bg-coral-50 hover:text-coral-600 hover:border-coral-200 active:scale-95 transition text-ink-secondary"
                        >
                          +{preset}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Barra Inferior Sticky con Resumen y Confirmación */}
        <div className="p-4 bg-surface border-t border-border shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div>
              <span className="text-[11px] text-ink-secondary uppercase tracking-wider block font-medium">
                Unidades Seleccionadas:
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-lg font-black text-ink-primary">
                  {totalSelectedUnits}
                </span>
                <span className="text-xs text-ink-muted">tubos / frascos</span>
              </div>
            </div>

            <div className="hidden sm:block border-l border-border pl-6">
              <span className="text-[11px] text-ink-secondary uppercase tracking-wider block font-medium">
                Total Estimado:
              </span>
              <span className="font-mono text-lg font-black text-coral-600">
                {totalEstimatedAmount} €
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-11 bg-canvas hover:bg-surface-muted border border-border text-ink-secondary font-bold text-xs rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={totalSelectedUnits === 0}
              onClick={handleConfirm}
              className="px-6 h-11 bg-coral-500 hover:bg-coral-600 active:scale-[0.99] text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-2 disabled:opacity-40"
            >
              <Check className="w-4 h-4" />
              <span>
                Agregar {totalSelectedUnits > 0 ? `${totalSelectedUnits} Unidades` : 'al Pedido'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
