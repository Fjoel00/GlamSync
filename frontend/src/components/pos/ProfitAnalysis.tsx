import React, { useState } from 'react';
import Decimal from 'decimal.js';
import { CartItem } from '../../store/cart.store';

export type CostOffer = { id?: string; amount: string; source: string };
export type CostMap = Record<string, CostOffer[]>;
const cheapest = (offers: CostOffer[] | undefined) => (offers || []).filter(o => o.amount !== '' && Number.isFinite(Number(o.amount)) && Number(o.amount) >= 0).reduce<CostOffer | undefined>((best, o) => !best || new Decimal(o.amount).lt(best.amount) ? o : best, undefined);

export function calculateProfit(items: CartItem[], costs: CostMap) {
  let revenue = new Decimal(0), cost = new Decimal(0), missing = 0;
  for (const item of items) {
    const value = cheapest(costs[item.productSku])?.amount;
    if (value === undefined || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0) { missing++; continue; }
    revenue = revenue.plus(item.lineTotal);
    cost = cost.plus(new Decimal(value).times(item.quantity));
  }
  const profit = revenue.minus(cost);
  return { revenue, cost, profit, missing, margin: revenue.gt(0) ? profit.div(revenue).times(100) : null };
}

export const ProfitAnalysis: React.FC<{ items: CartItem[]; costs: CostMap; onSave?: (sku: string, amount: string, source: string) => Promise<void>; onRemove?: (sku: string, index: number) => Promise<void> }> = ({ items, costs, onSave, onRemove }) => {
  const [editing, setEditing] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  const result = calculateProfit(items, costs);
  if (!items.length) return null;
  return <section className="rounded-xl border border-border bg-surface p-3 text-xs text-ink-primary space-y-2" aria-label="Análisis interno de rentabilidad">
    <div><strong>Análisis interno · estimación bruta</strong><p className="text-ink-secondary mt-1">Usa costes y ventas con la misma base de IVA. No incluye gastos generales.</p></div>
    {onSave && Array.from(new Map(items.map(i => [i.productSku, i])).values()).map(item => {
      const c = cheapest(costs[item.productSku]);
      const paidLines = items.filter(i => i.productSku === item.productSku);
      const line = calculateProfit(paidLines, costs);
      return <div key={item.productSku} className="border-t border-border pt-2">
        <div className="flex justify-between gap-2"><span className="font-semibold break-words">{item.productName.replace(' (BONIFICADO)', '')}</span><button type="button" className="text-coral-600 font-bold shrink-0" onClick={() => { setEditing(item.productSku); setAmount(''); setSource(''); setError(''); }}>{c ? 'Añadir oferta' : 'Añadir coste'}</button></div>
        {c ? <p className="text-ink-secondary mt-1">Coste menor registrado: {new Decimal(c.amount).toFixed(2)} €/ud · {c.source || 'Sin origen'} {line.margin !== null && <>· Ganancia: {line.profit.toFixed(2)} € · Margen: {line.margin.toFixed(1)} %</>}</p> : <p className="text-amber-700 mt-1">Coste pendiente</p>}
        {onRemove && (costs[item.productSku] || []).length > 0 && <details className="mt-1 text-ink-secondary"><summary className="cursor-pointer">Ver ofertas registradas</summary>{costs[item.productSku].map((offer, index) => <div key={index} className="flex justify-between gap-2 py-1"><span>{offer.amount} € · {offer.source}</span><button type="button" className="text-red-700" onClick={() => onRemove(item.productSku, index).catch(() => setError('No se pudo eliminar la oferta.'))}>Eliminar</button></div>)}</details>}
        {editing === item.productSku && <div className="flex flex-wrap gap-2 mt-2">
          <label className="sr-only" htmlFor={`cost-${item.cartItemId}`}>Coste por unidad</label><input id={`cost-${item.cartItemId}`} aria-label="Coste por unidad" type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="Coste €/ud" className="w-28 border border-border rounded-lg px-2 py-1.5" />
          <input aria-label="Origen del coste" value={source} onChange={e => setSource(e.target.value)} placeholder="Factura o tarifa y fecha" className="min-w-40 flex-1 border border-border rounded-lg px-2 py-1.5" />
          <button type="button" className="bg-coral-600 text-white rounded-lg px-3 py-1.5 font-bold" onClick={async () => { if (!amount.trim() || !Number.isFinite(Number(amount)) || Number(amount) < 0 || !source.trim()) { setError('Indica un coste válido y su origen.'); return; } try { await onSave(item.productSku, new Decimal(amount).toFixed(2), source.trim()); setEditing(null); setError(''); } catch { setError('No se pudo guardar el coste.'); } }}>Guardar</button>
          <button type="button" onClick={() => setEditing(null)} className="px-2">Cancelar</button>{error && <p role="alert" className="w-full text-red-700">{error}</p>}
        </div>}
      </div>;
    })}
    <div className="border-t border-border pt-2 font-semibold">{result.missing ? <span className="text-amber-700">Faltan costes en {result.missing} {result.missing === 1 ? 'línea' : 'líneas'}; el total no está disponible.</span> : <>Coste total: {result.cost.toFixed(2)} € · Ganancia: {result.profit.toFixed(2)} € · Margen: {result.margin === null ? '—' : `${result.margin.toFixed(1)} %`}</>}</div>
    <p className="text-ink-secondary">Incluye el coste de las unidades bonificadas. Se usa la oferta menor registrada (base sin IVA); revisa que siga vigente. Los costes se sincronizan con el servidor para administración.</p>
  </section>;
};
