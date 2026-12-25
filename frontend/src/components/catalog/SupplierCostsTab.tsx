import React, { useEffect, useState, useMemo } from 'react';
import { ApiClient } from '../../services/api.client';
import { db } from '../../db/dexie.db';
import { Plus, Trash2, Search, Wallet, RefreshCw, AlertCircle, CheckCircle2 } from 'lucide-react';
import Decimal from 'decimal.js';

interface CostOfferRow {
  id: string;
  sku: string;
  amount: string;
  source: string;
  vatIncluded: boolean;
  validUntil: string | null;
  notes: string | null;
  createdAt: string;
}

interface SupplierCostsTabProps {
  products: Array<{ id: string; sku: string; name: string; brand?: string; basePrice: string | number }>;
}

export const SupplierCostsTab: React.FC<SupplierCostsTabProps> = ({ products }) => {
  const [costMap, setCostMap] = useState<Record<string, CostOfferRow[]>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sku, setSku] = useState('');
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState('');
  const [vatIncluded, setVatIncluded] = useState(false);
  const [validUntil, setValidUntil] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const productBySku = useMemo(
    () => new Map(products.map((p) => [p.sku.toUpperCase(), p])),
    [products],
  );

  const fetchCosts = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await ApiClient.get<Record<string, CostOfferRow[]>>('/catalog/costs');
      setCostMap(data || {});
      await db.app_metadata.put({ key: 'private_product_costs', value: data || {} });
    } catch (err: any) {
      setError(err.message || 'No se pudieron cargar los costes de proveedor.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCosts();
  }, []);

  const handleAddOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanSku = sku.trim().toUpperCase();
    const numAmt = Number(amount.replace(',', '.'));
    if (!cleanSku || !source.trim() || !Number.isFinite(numAmt) || numAmt < 0) {
      setError('Indica un SKU válido, coste numérico (>= 0) y origen/tarifa.');
      return;
    }

    setIsSubmitting(true);
    try {
      await ApiClient.post('/catalog/costs', {
        sku: cleanSku,
        amount: new Decimal(numAmt).toFixed(2),
        source: source.trim(),
        vatIncluded,
        validUntil: validUntil || undefined,
      });
      setSku('');
      setAmount('');
      setSource('');
      setValidUntil('');
      setSuccess(`Coste registrado para ${cleanSku}.`);
      await fetchCosts();
    } catch (err: any) {
      setError(err.message || 'Error guardando coste de proveedor.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await ApiClient.delete(`/catalog/costs/${id}`);
      await fetchCosts();
    } catch (err: any) {
      setError(err.message || 'No se pudo eliminar la oferta.');
    }
  };

  const rows = useMemo(() => {
    const flat: Array<{
      sku: string;
      productName: string;
      brand: string;
      basePrice: number | null;
      offers: CostOfferRow[];
      bestBaseCost: number;
      marginPct: number | null;
    }> = [];

    for (const [offerSku, offers] of Object.entries(costMap)) {
      if (!offers || offers.length === 0) continue;
      const prod = productBySku.get(offerSku.toUpperCase());
      const baseCosts = offers.map((o) =>
        o.vatIncluded ? Number(o.amount) / 1.21 : Number(o.amount),
      );
      const bestBaseCost = Math.min(...baseCosts);
      const basePrice = prod ? Number(prod.basePrice) : null;
      const marginPct =
        basePrice && basePrice > 0 ? ((basePrice - bestBaseCost) / basePrice) * 100 : null;

      flat.push({
        sku: offerSku,
        productName: prod?.name || 'SKU sin producto vinculado',
        brand: prod?.brand || '—',
        basePrice,
        offers,
        bestBaseCost,
        marginPct,
      });
    }

    const q = search.trim().toLowerCase();
    return flat
      .filter((r) => {
        if (!q) return true;
        return (
          r.sku.toLowerCase().includes(q) ||
          r.productName.toLowerCase().includes(q) ||
          r.brand.toLowerCase().includes(q) ||
          r.offers.some((o) => o.source.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.sku.localeCompare(b.sku));
  }, [costMap, productBySku, search]);

  return (
    <div className="space-y-5">
      {/* Formulario de alta rápida de coste de proveedor */}
      <form
        onSubmit={handleAddOffer}
        className="bg-surface rounded-2xl border border-border shadow-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-base font-extrabold text-ink-primary flex items-center gap-2">
              <Wallet className="w-4 h-4 text-coral-600" />
              <span>Registrar Coste de Proveedor (Solo Admin)</span>
            </h2>
            <p className="text-xs text-ink-secondary mt-0.5">
              Estos costes se sincronizan en el servidor y alimentan automáticamente los márgenes en Pedidos y Reportes.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchCosts}
            className="p-2 rounded-xl bg-canvas border border-border text-ink-secondary hover:text-ink-primary"
            title="Refrescar costes"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-coral-600' : ''}`} />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
              SKU Oficial
            </label>
            <input
              type="text"
              list="glamsync-sku-options"
              value={sku}
              onChange={(e) => setSku(e.target.value.toUpperCase())}
              placeholder="Ej: ING001074"
              required
              className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-mono font-bold text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
            />
            <datalist id="glamsync-sku-options">
              {products.slice(0, 400).map((p) => (
                <option key={p.id} value={p.sku}>
                  {p.name}
                </option>
              ))}
            </datalist>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
              Coste Unitario (€)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Ej: 2.20"
              required
              className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-mono font-bold text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
            />
          </div>

          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
              Proveedor / Tarifa y Fecha
            </label>
            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="Ej: Tarifa ING Nov 2026 · Factura #1654"
              required
              className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-medium text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
              Vigencia (opcional)
            </label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs font-mono text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={vatIncluded}
              onChange={(e) => setVatIncluded(e.target.checked)}
              className="rounded border-border text-coral-600 focus:ring-coral-500"
            />
            <span>Este coste ya incluye IVA 21% (se normalizará automáticamente a base sin IVA)</span>
          </label>

          <button
            type="submit"
            disabled={isSubmitting}
            className="h-10 px-5 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>{isSubmitting ? 'Guardando...' : 'Guardar Coste'}</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="p-3 rounded-xl bg-safe-bg border border-safe/30 text-safe text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}
      </form>

      {/* Tabla de costes registrados y márgenes */}
      <div className="bg-surface rounded-2xl border border-border shadow-card overflow-hidden">
        <div className="p-4 border-b border-border bg-canvas flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-ink-primary">
            Costes Registrados por SKU ({rows.length})
          </h3>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar SKU, producto o proveedor..."
              className="w-full h-9 pl-9 pr-3 bg-surface border border-border rounded-xl text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {rows.length === 0 ? (
            <div className="py-12 text-center text-xs text-ink-muted">
              Aún no hay costes de proveedor registrados. Añade uno arriba o ejecuta el importador `npm run import:supplier-costs`.
            </div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-canvas text-[10px] font-bold uppercase text-ink-muted border-b border-border">
                  <th className="py-3 px-4">SKU / Producto</th>
                  <th className="py-3 px-3 text-right">Precio Venta (Base)</th>
                  <th className="py-3 px-3 text-right">Menor Coste Base</th>
                  <th className="py-3 px-3 text-right">Margen Est.</th>
                  <th className="py-3 px-4">Ofertas / Tarifas Registradas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.sku} className="hover:bg-canvas/60">
                    <td className="py-3 px-4">
                      <span className="font-mono font-bold text-coral-700 text-[11px] block">{r.sku}</span>
                      <strong className="text-ink-primary">{r.productName}</strong>
                      <span className="text-[10px] text-ink-muted block">{r.brand}</span>
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-bold text-ink-primary">
                      {r.basePrice !== null ? `${r.basePrice.toFixed(2)} €` : '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-extrabold text-coral-700">
                      {r.bestBaseCost.toFixed(2)} €
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-black">
                      {r.marginPct !== null ? (
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] ${
                            r.marginPct >= 40
                              ? 'bg-safe-bg text-safe'
                              : r.marginPct >= 20
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-red-50 text-red-700'
                          }`}
                        >
                          {r.marginPct.toFixed(1)}%
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 space-y-1">
                      {r.offers.map((o) => (
                        <div
                          key={o.id}
                          className="flex items-center justify-between gap-2 bg-canvas border border-border rounded-lg px-2.5 py-1"
                        >
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-ink-primary">
                              {Number(o.amount).toFixed(2)} €
                            </span>
                            <span className="text-[10px] text-ink-muted ml-1.5">
                              {o.vatIncluded ? '(IVA incl.)' : '(sin IVA)'} · {o.source}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDelete(o.id)}
                            className="p-1 text-ink-muted hover:text-red-600 rounded"
                            title="Eliminar oferta"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};
