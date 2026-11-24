import React, { useState } from 'react';
import { X, PlusCircle, AlertCircle, Sparkles } from 'lucide-react';

interface CustomItemModalProps {
  onAddCustomItem: (name: string, price: number, quantity: number, brandHint?: string) => void;
  onClose: () => void;
}

export const CustomItemModal: React.FC<CustomItemModalProps> = ({ onAddCustomItem, onClose }) => {
  const [name, setName] = useState('');
  const [brandHint, setBrandHint] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Por favor indica el nombre o concepto del artículo.');
      return;
    }

    const price = parseFloat(priceStr.replace(',', '.'));
    if (isNaN(price) || price < 0) {
      setError('Por favor indica un precio válido (mayor o igual a 0,00 €).');
      return;
    }

    onAddCustomItem(name.trim(), price, quantity, brandHint.trim() || undefined);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-obsidian/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-surface rounded-2xl max-w-md w-full shadow-floating border border-border overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-5 py-4 border-b border-border bg-canvas flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-coral-50 flex items-center justify-center text-coral-500">
              <PlusCircle className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-ink-primary">Agregar Artículo No Catalogado</h3>
              <p className="text-[11px] text-ink-secondary">Venta libre fuera de catálogo oficial</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-ink-muted hover:text-ink-primary hover:bg-surface rounded-lg transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">Control de Calidad del Catálogo:</span>
              <p className="text-[11px] text-amber-800 leading-relaxed mt-0.5">
                Este artículo se registrará en la nota de pedido actual y pasará automáticamente a la <strong>Cola de Cuarentena</strong> para que Administración lo audite, mapee o incorpore como SKU oficial.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
              Nombre / Concepto del Producto *:
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Tinte Especial Tono 7.44 Cobrizo 100ml"
              className="w-full h-11 px-3 bg-canvas border border-border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
              autoFocus
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Marca Sugerida (Opcional):
              </label>
              <input
                type="text"
                value={brandHint}
                onChange={(e) => setBrandHint(e.target.value)}
                placeholder="Ej. ING, Lisap, Giubra..."
                className="w-full h-11 px-3 bg-canvas border border-border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
                Precio Unitario (€) *:
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="decimal"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  placeholder="0,00"
                  className="w-full h-11 pl-3 pr-7 bg-canvas border border-border rounded-xl text-sm font-bold font-mono focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
                  required
                />
                <span className="absolute right-3 top-3 text-xs font-bold text-ink-muted">€</span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
              Cantidad a Incluir:
            </label>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 6, 12].map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setQuantity(qty)}
                  className={`flex-1 h-9 rounded-lg text-xs font-bold font-mono transition ${
                    quantity === qty
                      ? 'bg-obsidian text-white shadow-sm'
                      : 'bg-canvas border border-border text-ink-secondary hover:bg-surface-muted'
                  }`}
                >
                  {qty}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 h-11 bg-canvas hover:bg-surface-muted border border-border text-ink-secondary font-bold text-xs rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 h-11 bg-coral-500 hover:bg-coral-600 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Agregar al Pedido</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
