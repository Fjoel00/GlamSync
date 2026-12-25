import React, { useEffect, useState } from 'react';
import { ApiClient } from '../services/api.client';
import { useAuthStore } from '../store/auth.store';
import {
  BarChart3,
  Gift,
  TrendingUp,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Search,
  Users,
  AlertTriangle,
  Wallet,
  Receipt,
  CheckCircle2,
  Ban,
} from 'lucide-react';

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(monthKey: string, delta: number) {
  const [y, m] = monthKey.split('-').map((n) => parseInt(n, 10));
  return getMonthKey(new Date(y, m - 1 + delta, 1));
}

function formatMonthLabel(monthKey: string) {
  const [y, m] = monthKey.split('-').map((n) => parseInt(n, 10));
  return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
}

function formatEur(val: string | number | undefined) {
  return `${Number(val || 0).toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export const ReportsSalesVsBonifPage: React.FC = () => {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN';

  const [mode, setMode] = useState<'month' | 'all'>('month');
  const [month, setMonth] = useState<string>(() => getMonthKey(new Date()));
  const [reportData, setReportData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const fetchReport = async (targetMode = mode, targetMonth = month) => {
    setIsLoading(true);
    setError(null);
    try {
      const query = targetMode === 'month' ? `?month=${encodeURIComponent(targetMonth)}` : '';
      const data = await ApiClient.get(`/reports/business-overview${query}`);
      setReportData(data);
    } catch (err: any) {
      setError(err.message || 'No se pudo cargar el panel de reportes (requiere conexión).');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReport(mode, month);
  }, [mode, month]);

  const kpis = reportData?.kpis;
  const profitability = reportData?.profitability;
  const portfolio = reportData?.portfolioHealth;
  const dailySeries: Array<{ date: string; orders: number; baseRevenue: number; totalWithVat: number; bonifiedValue: number }> =
    reportData?.dailySeries || [];
  const topCustomers: any[] = reportData?.topCustomers || [];

  const bonifRatio = parseFloat(kpis?.bonificationUnitPercentage || '0');
  const soldRatio = Math.max(0, 100 - bonifRatio);
  const maxDailyVal = Math.max(1, ...dailySeries.map((d) => d.totalWithVat));

  const filteredDetails = (reportData?.details || []).filter((row: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (row.sku && row.sku.toLowerCase().includes(q)) ||
      (row.productName && row.productName.toLowerCase().includes(q)) ||
      (row.brand && row.brand.toLowerCase().includes(q)) ||
      (row.category && row.category.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex-1 flex flex-col bg-canvas overflow-y-auto p-3 sm:p-5 lg:p-7 pb-24 md:pb-8 space-y-5">
      {/* Cabecera */}
      <div className="bg-surface p-4 sm:p-5 rounded-2xl border border-border shadow-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-coral-500 text-white flex items-center justify-center shrink-0 shadow-sm">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-coral-600 font-bold block">
              Panel de Decisiones · AlmeriaBeauty
            </span>
            <h1 className="text-lg sm:text-xl font-black text-ink-primary tracking-tight">
              Ventas, Rentabilidad y Cartera
            </h1>
            <p className="text-xs text-ink-secondary mt-0.5">
              Control mensual de facturación (Base + IVA 21%), impacto real del 3+3, margen y salud de clientes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center bg-canvas p-1 rounded-xl border border-border">
            <button
              type="button"
              onClick={() => setMode('month')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                mode === 'month' ? 'bg-surface text-coral-600 shadow-card' : 'text-ink-secondary'
              }`}
            >
              Por Mes
            </button>
            <button
              type="button"
              onClick={() => setMode('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                mode === 'all' ? 'bg-surface text-coral-600 shadow-card' : 'text-ink-secondary'
              }`}
            >
              Histórico
            </button>
          </div>

          {mode === 'month' && (
            <div className="flex items-center bg-canvas border border-border rounded-xl p-1">
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, -1))}
                className="w-8 h-8 rounded-lg hover:bg-surface flex items-center justify-center text-ink-primary"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs font-extrabold text-ink-primary capitalize min-w-[132px] text-center">
                {formatMonthLabel(month)}
              </span>
              <button
                type="button"
                onClick={() => setMonth((m) => shiftMonth(m, 1))}
                className="w-8 h-8 rounded-lg hover:bg-surface flex items-center justify-center text-ink-primary"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => fetchReport(mode, month)}
            disabled={isLoading}
            className="h-10 px-3 rounded-xl bg-canvas border border-border text-ink-secondary hover:text-ink-primary text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-coral-500' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* KPIs principales */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-surface p-4 rounded-2xl border border-coral-200 shadow-card">
          <div className="flex items-center justify-between text-coral-600 text-[11px] font-bold uppercase tracking-wider mb-1.5">
            <span>Total Pedidos (IVA incl.)</span>
            <Receipt className="w-4 h-4" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-ink-primary font-mono tabular-nums">
            {formatEur(kpis?.totalWithVat)}
          </p>
          <p className="text-[11px] text-ink-secondary font-mono mt-1">
            Base: {formatEur(kpis?.totalBaseRevenue)} · IVA: {formatEur(kpis?.totalVatAmount)}
          </p>
        </div>

        <div className="bg-surface p-4 rounded-2xl border border-border shadow-card">
          <div className="flex items-center justify-between text-ink-secondary text-[11px] font-bold uppercase tracking-wider mb-1.5">
            <span>Notas & Ticket Medio</span>
            <TrendingUp className="w-4 h-4 text-coral-500" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-ink-primary font-mono tabular-nums">
            {kpis?.activeOrdersCount || 0}{' '}
            <span className="text-xs font-sans font-bold text-ink-muted">activas</span>
          </p>
          <div className="flex items-center justify-between text-[11px] mt-1">
            <span className="text-ink-secondary">Ticket: <strong className="font-mono">{formatEur(kpis?.averageTicket)}</strong></span>
            {(kpis?.cancelledOrdersCount || 0) > 0 && (
              <span className="text-red-600 font-bold inline-flex items-center gap-0.5">
                <Ban className="w-3 h-3" /> {kpis.cancelledOrdersCount} anul.
              </span>
            )}
          </div>
        </div>

        <div className="bg-surface p-4 rounded-2xl border border-border shadow-card">
          <div className="flex items-center justify-between text-safe text-[11px] font-bold uppercase tracking-wider mb-1.5">
            <span>Bonificaciones 3+3</span>
            <Gift className="w-4 h-4" />
          </div>
          <p className="text-2xl sm:text-3xl font-black text-safe font-mono tabular-nums">
            {kpis?.totalUnitsBonified || 0}{' '}
            <span className="text-xs font-sans font-bold text-ink-muted">uds</span>
          </p>
          <p className="text-[11px] text-ink-secondary mt-1">
            Valor lista: <strong className="font-mono">{formatEur(kpis?.totalBonifiedReferenceCost)}</strong> ({kpis?.bonificationUnitPercentage || '0%'})
          </p>
        </div>

        {isAdmin && profitability ? (
          <div className="bg-surface p-4 rounded-2xl border border-safe/30 shadow-card">
            <div className="flex items-center justify-between text-coral-700 text-[11px] font-bold uppercase tracking-wider mb-1.5">
              <span>Margen Bruto (Admin)</span>
              <Wallet className="w-4 h-4" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-coral-700 font-mono tabular-nums">
              {profitability.estimatedMarginPercentage ?? '—'}
            </p>
            <p className="text-[11px] text-ink-secondary mt-1">
              Ganancia est.: <strong className="font-mono text-ink-primary">{formatEur(profitability.estimatedGrossProfit)}</strong>
              {profitability.itemsMissingCost > 0 && (
                <span className="text-amber-700 block text-[10px]">
                  {profitability.itemsMissingCost} líneas sin coste registrado
                </span>
              )}
            </p>
          </div>
        ) : (
          <div className="bg-surface p-4 rounded-2xl border border-amber-200 shadow-card">
            <div className="flex items-center justify-between text-amber-700 text-[11px] font-bold uppercase tracking-wider mb-1.5">
              <span>Pendiente de Cobro</span>
              <Wallet className="w-4 h-4" />
            </div>
            <p className="text-2xl sm:text-3xl font-black text-amber-800 font-mono tabular-nums">
              {formatEur(kpis?.totalPending)}
            </p>
            <p className="text-[11px] text-ink-secondary mt-1">
              Cobrado en el período: <strong className="font-mono text-safe">{formatEur(kpis?.totalPaid)}</strong>
            </p>
          </div>
        )}
      </div>

      {/* Gráficas: Evolución diaria + Gauge 3+3 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Gráfica de barras por día */}
        <div className="lg:col-span-2 bg-surface p-5 rounded-2xl border border-border shadow-card flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-ink-primary">Actividad Diaria de Pedidos</h2>
              <p className="text-[11px] text-ink-secondary">Importe total diario con IVA incluido</p>
            </div>
            <span className="text-xs font-mono font-bold text-coral-600 bg-coral-50 px-2.5 py-1 rounded-full border border-coral-200">
              {dailySeries.length} días con pedidos
            </span>
          </div>

          {dailySeries.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-ink-muted bg-canvas rounded-xl border border-border">
              Sin pedidos registrados en este período todavía.
            </div>
          ) : (
            <div className="h-48 flex items-end gap-2 pt-6 pb-2 px-2 bg-canvas rounded-xl border border-border overflow-x-auto">
              {dailySeries.map((day) => {
                const heightPct = Math.max(8, Math.round((day.totalWithVat / maxDailyVal) * 100));
                const shortDay = day.date.slice(8, 10) + '/' + day.date.slice(5, 7);
                return (
                  <div
                    key={day.date}
                    className="flex-1 min-w-[34px] max-w-[64px] h-full flex flex-col items-center justify-end group"
                    title={`${shortDay}: ${formatEur(day.totalWithVat)} (${day.orders} notas)`}
                  >
                    <span className="text-[9px] font-mono font-bold text-ink-secondary mb-1 opacity-0 group-hover:opacity-100 transition whitespace-nowrap">
                      {Math.round(day.totalWithVat)}€
                    </span>
                    <div
                      className="w-full rounded-t-lg bg-coral-500 group-hover:bg-coral-600 transition-all duration-300"
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[10px] font-mono text-ink-muted mt-1.5 font-semibold">
                      {shortDay}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Radial Gauge Bonificaciones 3+3 */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-card flex flex-col items-center justify-between text-center">
          <span className="text-[11px] font-mono text-ink-muted uppercase font-bold tracking-wider">
            Proporción Venta vs 3+3
          </span>

          <div className="relative w-36 h-36 my-2 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="40" stroke="#EDF5F3" strokeWidth="10" fill="transparent" />
              <circle
                cx="50"
                cy="50"
                r="40"
                stroke="#1A273E"
                strokeWidth="10"
                fill="transparent"
                strokeDasharray="251.2"
                strokeDashoffset={251.2 * (1 - soldRatio / 100)}
                strokeLinecap="round"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                stroke="#108474"
                strokeWidth="10"
                fill="transparent"
                strokeDasharray="251.2"
                strokeDashoffset={251.2 * (1 - bonifRatio / 100)}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-2xl font-black text-ink-primary font-mono">
                {kpis?.bonificationUnitPercentage || '0%'}
              </span>
              <span className="text-[10px] text-ink-muted font-bold uppercase">Regalo</span>
            </div>
          </div>

          <div className="w-full grid grid-cols-2 gap-2 text-left pt-2 border-t border-border text-[11px]">
            <div className="bg-canvas p-2 rounded-lg">
              <span className="text-ink-muted block">Vendidas</span>
              <strong className="font-mono text-ink-primary">{kpis?.totalUnitsSold || 0} uds</strong>
            </div>
            <div className="bg-canvas p-2 rounded-lg">
              <span className="text-ink-muted block">Retorno real/ud</span>
              <strong className="font-mono text-coral-600">
                {kpis?.totalUnitsDelivered > 0
                  ? formatEur(Number(kpis.totalBaseRevenue) / Number(kpis.totalUnitsDelivered))
                  : '0,00 €'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Top Salones + Salud de Cartera */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Top Salones */}
        <div className="bg-surface rounded-2xl border border-border shadow-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-canvas flex items-center justify-between">
            <h2 className="text-xs font-extrabold text-ink-primary uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-4 h-4 text-coral-600" />
              <span>Principales Salones del Período</span>
            </h2>
            <span className="text-[11px] text-ink-muted font-mono">{topCustomers.length} activos</span>
          </div>
          <div className="divide-y divide-border max-h-72 overflow-y-auto">
            {topCustomers.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">Sin pedidos en el período.</div>
            ) : (
              topCustomers.map((c) => (
                <div key={c.customerId} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-ink-primary truncate">{c.businessName}</p>
                    <p className="text-[11px] text-ink-muted">
                      {c.code} · {c.ordersCount} {c.ordersCount === 1 ? 'pedido' : 'pedidos'}
                      {c.city ? ` · ${c.city}` : ''}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono font-black text-ink-primary block">{formatEur(c.totalWithVat)}</span>
                    {Number(c.bonifiedValue) > 0 && (
                      <span className="text-[10px] font-mono text-safe block">+{formatEur(c.bonifiedValue)} bonif.</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Salud de Cartera y Trazabilidad */}
        <div className="bg-surface rounded-2xl border border-border shadow-card p-4 sm:p-5 flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between border-b border-border pb-3">
            <h2 className="text-xs font-extrabold text-ink-primary uppercase tracking-wider flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-coral-600" />
              <span>Salud de Cartera y Trazabilidad</span>
            </h2>
            <span className="text-xs font-mono font-bold text-ink-secondary">
              {portfolio?.totalActiveCustomers || 0} salones
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <span className="text-[10px] font-bold uppercase text-amber-800 block">Deuda Total en Calle</span>
              <span className="text-xl font-black font-mono text-amber-900 block mt-0.5">
                {formatEur(portfolio?.totalReceivables)}
              </span>
              <span className="text-[11px] text-amber-700">{portfolio?.debtorsCount || 0} salones con saldo</span>
            </div>
            <div className="p-3 rounded-xl bg-canvas border border-border">
              <span className="text-[10px] font-bold uppercase text-ink-muted block">Fichas por Completar</span>
              <span className="text-xl font-black font-mono text-ink-primary block mt-0.5">
                {portfolio?.incompleteCustomersCount || 0}
              </span>
              <span className="text-[11px] text-ink-secondary">salones con algún dato pendiente</span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2 rounded-lg bg-canvas border border-border">
              <span className="font-mono font-black text-amber-800 block text-base">{portfolio?.missingPhoneCount || 0}</span>
              <span className="text-[10px] text-ink-muted font-bold">Sin tel.</span>
            </div>
            <div className="p-2 rounded-lg bg-canvas border border-border">
              <span className="font-mono font-black text-amber-800 block text-base">{portfolio?.missingEmailCount || 0}</span>
              <span className="text-[10px] text-ink-muted font-bold">Sin email</span>
            </div>
            <div className="p-2 rounded-lg bg-canvas border border-border">
              <span className="font-mono font-black text-amber-800 block text-base">{portfolio?.missingTaxIdCount || 0}</span>
              <span className="text-[10px] text-ink-muted font-bold">Sin NIF</span>
            </div>
            <div className="p-2 rounded-lg bg-canvas border border-border">
              <span className="font-mono font-black text-amber-800 block text-base">{portfolio?.missingAddressCount || 0}</span>
              <span className="text-[10px] text-ink-muted font-bold">Sin dir.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabla desglosada por producto */}
      <div className="bg-surface rounded-2xl border border-border shadow-card overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border bg-canvas flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-extrabold text-xs text-ink-primary uppercase tracking-wider">
            Rendimiento por Producto ({filteredDetails.length})
          </h2>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
            <input
              type="text"
              placeholder="Buscar SKU, producto, marca..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-surface border border-border rounded-xl text-xs text-ink-primary font-medium outline-none focus:ring-2 focus:ring-coral-500"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredDetails.length === 0 ? (
            <div className="py-12 text-center text-ink-muted text-xs">
              Sin movimientos de productos para el período seleccionado.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-canvas text-[10px] font-bold text-ink-muted uppercase tracking-wider border-b border-border">
                  <th className="py-3 px-4">SKU / Producto</th>
                  <th className="py-3 px-3">Marca</th>
                  <th className="py-3 px-3 text-right">Vend.</th>
                  <th className="py-3 px-3 text-right">Bonif.</th>
                  <th className="py-3 px-3 text-right">% Bonif.</th>
                  <th className="py-3 px-3 text-right">Base Fact.</th>
                  {isAdmin && (
                    <>
                      <th className="py-3 px-3 text-right">Coste Ud.</th>
                      <th className="py-3 px-3 text-right">Ganancia</th>
                      <th className="py-3 px-4 text-right">Margen</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {filteredDetails.map((row: any) => (
                  <tr key={`${row.productId || 'c'}-${row.sku}`} className="hover:bg-canvas/70 transition">
                    <td className="py-2.5 px-4">
                      <span className="font-mono text-ink-muted text-[10px] block">{row.sku}</span>
                      <strong className="text-ink-primary font-bold">{row.productName}</strong>
                    </td>
                    <td className="py-2.5 px-3 text-ink-secondary font-semibold">{row.brand || '—'}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-ink-primary">{row.unitsSold}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-safe">{row.unitsBonified}</td>
                    <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">{row.bonificationUnitPercentage}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-extrabold text-ink-primary">
                      {formatEur(row.revenueCollectedBilled)}
                    </td>
                    {isAdmin && (
                      <>
                        <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">
                          {row.unitCost ? formatEur(row.unitCost) : <span className="text-amber-700 text-[10px]">Pendiente</span>}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-coral-700">
                          {row.estimatedProfit ? formatEur(row.estimatedProfit) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-black">
                          {row.marginPercentage ? (
                            <span className="px-2 py-0.5 rounded-md bg-safe-bg text-safe text-[11px]">
                              {row.marginPercentage}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                      </>
                    )}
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
