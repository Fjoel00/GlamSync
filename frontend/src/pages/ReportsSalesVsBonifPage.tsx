import React, { useEffect, useState } from 'react';
import { ApiClient } from '../services/api.client';
import {
  BarChart3,
  Gift,
  TrendingUp,
  Percent,
  RefreshCw,
  Calendar,
  Search,
  ArrowUpRight,
  Filter,
  CheckCircle2,
} from 'lucide-react';

export const ReportsSalesVsBonifPage: React.FC = () => {
  const [reportData, setReportData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros de fecha
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const fetchReport = async (from?: string, to?: string) => {
    setIsLoading(true);
    setError(null);
    try {
      let query = '';
      const params = new URLSearchParams();
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (params.toString()) query = `?${params.toString()}`;

      const data = await ApiClient.get(`/reports/sales-vs-bonifications${query}`);
      setReportData(data);
    } catch (err: any) {
      setError(err.message || 'Error cargando reporte analítico.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReport(fromDate, toDate);
  }, []);

  const handleApplyFilter = (e: React.FormEvent) => {
    e.preventDefault();
    fetchReport(fromDate, toDate);
  };

  const handleSetPreset = (preset: 'thisMonth' | 'lastMonth' | 'all') => {
    const now = new Date();
    if (preset === 'thisMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().split('T')[0];
      setFromDate(firstDay);
      setToDate(lastDay);
      fetchReport(firstDay, lastDay);
    } else if (preset === 'lastMonth') {
      const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString().split('T')[0];
      const lastDay = new Date(now.getFullYear(), now.getMonth(), 0).toISOString().split('T')[0];
      setFromDate(firstDay);
      setToDate(lastDay);
      fetchReport(firstDay, lastDay);
    } else {
      setFromDate('');
      setToDate('');
      fetchReport('', '');
    }
  };

  const kpis = reportData?.kpis;
  const bonifRatio = parseFloat(kpis?.bonificationUnitPercentage || '0');
  const soldRatio = 100 - bonifRatio;

  const filteredDetails = (reportData?.details || []).filter((row: any) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (row.sku && row.sku.toLowerCase().includes(q)) ||
      (row.productName && row.productName.toLowerCase().includes(q)) ||
      (row.category && row.category.toLowerCase().includes(q))
    );
  });

  return (
    <div className="flex-1 flex flex-col bg-canvas overflow-y-auto p-4 md:p-6 lg:p-8 space-y-6">
      {/* Cabecera Editorial SeMF */}
      <div className="bg-surface p-5 md:p-6 rounded-2xl border border-border shadow-soft flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-obsidian text-white flex items-center justify-center shrink-0 shadow-sm">
            <BarChart3 className="w-6 h-6 text-coral" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-muted font-bold">
                Auditoría Gerencial
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-coral"></span>
              <span className="text-[10px] font-mono text-coral font-bold">Esquema 3+3</span>
            </div>
            <h1 className="text-xl md:text-2xl font-black text-obsidian tracking-tight">
              Ventas vs. Bonificaciones
            </h1>
            <p className="text-xs text-muted max-w-xl mt-0.5">
              Control fiscal y comercial de mercadería facturada vs. mercadería entregada a coste cero (0,00 €) en albaranes.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => fetchReport(fromDate, toDate)}
            disabled={isLoading}
            className="p-2.5 text-muted hover:text-obsidian bg-canvas hover:bg-slate-200 border border-border rounded-xl transition flex items-center gap-2 text-xs font-bold"
            title="Recargar reporte"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-coral' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* Barra de Filtros de Fecha */}
      <div className="bg-surface p-4 rounded-2xl border border-border shadow-soft flex flex-col lg:flex-row items-center justify-between gap-4">
        <form onSubmit={handleApplyFilter} className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <div className="flex items-center gap-2 text-xs font-bold text-muted uppercase tracking-wider">
            <Calendar className="w-4 h-4 text-coral" />
            <span>Período:</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center bg-canvas border border-border rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] text-muted font-bold mr-1.5">Desde:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="bg-transparent text-xs font-mono text-obsidian font-bold outline-none"
              />
            </div>
            <div className="flex items-center bg-canvas border border-border rounded-xl px-2.5 py-1.5">
              <span className="text-[11px] text-muted font-bold mr-1.5">Hasta:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="bg-transparent text-xs font-mono text-obsidian font-bold outline-none"
              />
            </div>

            <button
              type="submit"
              className="px-4 py-2 bg-coral hover:bg-coral-dark text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filtrar</span>
            </button>
          </div>
        </form>

        {/* Presets Rápidos */}
        <div className="flex items-center gap-1.5 self-start lg:self-auto overflow-x-auto w-full lg:w-auto pb-1 lg:pb-0">
          <button
            type="button"
            onClick={() => handleSetPreset('thisMonth')}
            className="px-3 py-1.5 bg-canvas hover:bg-border text-obsidian text-xs font-bold rounded-lg border border-border transition whitespace-nowrap"
          >
            Este Mes
          </button>
          <button
            type="button"
            onClick={() => handleSetPreset('lastMonth')}
            className="px-3 py-1.5 bg-canvas hover:bg-border text-obsidian text-xs font-bold rounded-lg border border-border transition whitespace-nowrap"
          >
            Mes Anterior
          </button>
          <button
            type="button"
            onClick={() => handleSetPreset('all')}
            className="px-3 py-1.5 bg-canvas hover:bg-border text-obsidian text-xs font-bold rounded-lg border border-border transition whitespace-nowrap"
          >
            Histórico Completo
          </button>
        </div>
      </div>

      {/* Tarjetas KPI de Rendimiento */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Unidades Facturadas */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-soft flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted text-xs font-bold uppercase tracking-wider mb-2">
            <span>Unidades Vendidas</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <div>
            <p className="text-3xl font-black text-obsidian font-mono">
              {(kpis?.totalUnitsSold || 0).toLocaleString('es-ES')}
            </p>
            <span className="text-[11px] text-muted font-medium mt-1 block">
              Cobradas a precio de lista o promo
            </span>
          </div>
        </div>

        {/* Unidades Bonificadas */}
        <div className="bg-surface p-5 rounded-2xl border border-coral/30 shadow-soft flex flex-col justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-24 h-24 bg-coral/5 rounded-full -mr-8 -mt-8 pointer-events-none"></div>
          <div className="flex items-center justify-between text-coral text-xs font-bold uppercase tracking-wider mb-2">
            <span>Unidades Bonificadas</span>
            <Gift className="w-4 h-4 text-coral" />
          </div>
          <div>
            <p className="text-3xl font-black text-coral font-mono">
              {(kpis?.totalUnitsBonified || 0).toLocaleString('es-ES')}
            </p>
            <span className="text-[11px] text-muted font-medium mt-1 block">
              Entregadas a 0,00 € (3+3 / Promos)
            </span>
          </div>
        </div>

        {/* Facturación Neta Real */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-soft flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted text-xs font-bold uppercase tracking-wider mb-2">
            <span>Facturación Neta</span>
            <span className="font-mono text-xs font-black text-emerald-600">€</span>
          </div>
          <div>
            <p className="text-3xl font-black text-emerald-700 font-mono">
              {Number(kpis?.totalRevenueCollected || 0).toLocaleString('es-ES', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              €
            </p>
            <span className="text-[11px] text-muted font-medium mt-1 block">
              Importe líquido facturado
            </span>
          </div>
        </div>

        {/* Coste Referencial Bonificado */}
        <div className="bg-surface p-5 rounded-2xl border border-border shadow-soft flex flex-col justify-between">
          <div className="flex items-center justify-between text-muted text-xs font-bold uppercase tracking-wider mb-2">
            <span>Ahorro / Coste Bonif.</span>
            <span className="font-mono text-xs font-black text-coral">€</span>
          </div>
          <div>
            <p className="text-3xl font-black text-obsidian font-mono">
              {Number(kpis?.totalBonifiedReferenceCost || 0).toLocaleString('es-ES', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              €
            </p>
            <span className="text-[11px] text-muted font-medium mt-1 block">
              Valor de mercado de lo regalado
            </span>
          </div>
        </div>
      </div>

      {/* Gráfica Visual: Ratio Bonificación vs Venta (Radial Gauge SVG) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-surface p-6 rounded-2xl border border-border shadow-soft flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-mono text-muted uppercase font-bold tracking-wider mb-2">
            Ratio Global de Bonificación
          </span>

          {/* SVG Gauge */}
          <div className="relative w-44 h-44 my-2 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="40"
                className="stroke-canvas text-canvas"
                strokeWidth="10"
                fill="transparent"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                stroke="#141416"
                strokeWidth="10"
                fill="transparent"
                strokeDasharray="251.2"
                strokeDashoffset={251.2 * (1 - (soldRatio / 100))}
                strokeLinecap="round"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                stroke="#E05A3F"
                strokeWidth="10"
                fill="transparent"
                strokeDasharray="251.2"
                strokeDashoffset={251.2 * (1 - (bonifRatio / 100))}
                strokeLinecap="round"
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-3xl font-black text-obsidian font-mono">
                {kpis?.bonificationUnitPercentage || '0.00%'}
              </span>
              <span className="text-[10px] text-muted font-bold uppercase tracking-wider">
                Bonificado
              </span>
            </div>
          </div>

          <div className="w-full flex items-center justify-center gap-6 mt-3 pt-3 border-t border-border">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-obsidian"></span>
              <span className="text-xs font-bold text-obsidian">
                Vendidas ({soldRatio.toFixed(1)}%)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-coral"></span>
              <span className="text-xs font-bold text-coral">
                Bonificadas ({bonifRatio.toFixed(1)}%)
              </span>
            </div>
          </div>
        </div>

        {/* Resumen Comercial de Bonificaciones */}
        <div className="lg:col-span-2 bg-surface p-6 rounded-2xl border border-border shadow-soft flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h2 className="text-sm font-bold text-obsidian uppercase tracking-wider">
                Impacto de la Promoción "3+3"
              </h2>
              <span className="text-xs font-mono font-bold text-coral bg-coral/10 px-2.5 py-1 rounded-full">
                {kpis?.totalUnitsDelivered || 0} unidades totales entregadas
              </span>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span className="text-obsidian">Unidades Cobradas</span>
                  <span className="font-mono text-obsidian">
                    {kpis?.totalUnitsSold || 0} u. ({soldRatio.toFixed(1)}%)
                  </span>
                </div>
                <div className="w-full h-3 bg-canvas rounded-full overflow-hidden flex">
                  <div
                    className="bg-obsidian h-full transition-all duration-500"
                    style={{ width: `${soldRatio}%` }}
                  ></div>
                  <div
                    className="bg-coral h-full transition-all duration-500"
                    style={{ width: `${bonifRatio}%` }}
                  ></div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div className="p-3 bg-canvas rounded-xl border border-border">
                  <span className="text-[11px] text-muted uppercase font-bold block mb-1">
                    Precio Medio Cobrado / Unidad
                  </span>
                  <span className="text-lg font-black text-obsidian font-mono">
                    {kpis?.totalUnitsSold > 0
                      ? (
                          Number(kpis.totalRevenueCollected) /
                          Number(kpis.totalUnitsSold)
                        ).toLocaleString('es-ES', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : '0,00'}{' '}
                    €
                  </span>
                </div>

                <div className="p-3 bg-canvas rounded-xl border border-border">
                  <span className="text-[11px] text-muted uppercase font-bold block mb-1">
                    Retorno Efectivo Real (Ingreso / Total Entregado)
                  </span>
                  <span className="text-lg font-black text-emerald-700 font-mono">
                    {kpis?.totalUnitsDelivered > 0
                      ? (
                          Number(kpis.totalRevenueCollected) /
                          Number(kpis.totalUnitsDelivered)
                        ).toLocaleString('es-ES', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })
                      : '0,00'}{' '}
                    € / ud.
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-border flex items-center gap-2 text-xs text-muted">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Este cálculo respeta la separación contable: las bonificaciones tienen precio 0,00 € en el albarán oficial para no distorsionar el IVA ni generar cuentas por cobrar ficticias.
            </span>
          </div>
        </div>
      </div>

      {/* Tabla Desglosada por Producto */}
      <div className="bg-surface rounded-2xl border border-border shadow-soft overflow-hidden flex flex-col">
        <div className="p-4 border-b border-border bg-canvas flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="font-bold text-xs text-obsidian uppercase tracking-wider">
              Desglose Comparativo por Producto ({filteredDetails.length})
            </h2>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="text"
              placeholder="Buscar por SKU, producto o categoría..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-surface border border-border rounded-xl text-xs text-obsidian font-medium outline-none focus:border-coral transition"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {isLoading && !reportData ? (
            <div className="py-16 text-center text-muted text-sm font-medium">
              Cargando auditoría analítica...
            </div>
          ) : error ? (
            <div className="p-8 text-center text-red-600 text-xs font-bold">{error}</div>
          ) : filteredDetails.length === 0 ? (
            <div className="py-16 text-center text-muted text-sm font-medium">
              No se encontraron registros de venta para el período o filtro seleccionado.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-canvas text-[11px] font-bold text-muted uppercase tracking-wider border-b border-border">
                  <th className="py-3 px-4">SKU / Producto</th>
                  <th className="py-3 px-4">Categoría</th>
                  <th className="py-3 px-4 text-right">Vendidas</th>
                  <th className="py-3 px-4 text-right">Bonificadas</th>
                  <th className="py-3 px-4 text-right">Total Ud.</th>
                  <th className="py-3 px-4 text-right">% Bonif.</th>
                  <th className="py-3 px-4 text-right">Facturado (€)</th>
                  <th className="py-3 px-4 text-right">Valor Ahorro (€)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {filteredDetails.map((row: any) => {
                  const pRatio = parseFloat(row.bonificationUnitPercentage || '0');
                  const isHighBonif = pRatio >= 50;

                  return (
                    <tr key={row.productId + (row.sku || '')} className="hover:bg-canvas/60 transition">
                      <td className="py-3 px-4">
                        <span className="font-mono text-muted text-[11px] block">{row.sku}</span>
                        <strong className="text-obsidian font-bold">{row.productName}</strong>
                      </td>
                      <td className="py-3 px-4 text-muted font-medium">{row.category}</td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-obsidian">
                        {row.unitsSold}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-coral">
                        {row.unitsBonified}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-muted">
                        {row.totalUnitsDelivered}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] ${
                            isHighBonif
                              ? 'bg-coral/10 text-coral font-black'
                              : 'bg-canvas text-obsidian'
                          }`}
                        >
                          {row.bonificationUnitPercentage}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-emerald-700">
                        {Number(row.revenueCollectedBilled).toLocaleString('es-ES', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        €
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-muted">
                        {Number(row.bonifiedReferenceCost).toLocaleString('es-ES', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}{' '}
                        €
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};