import React, { useState, useEffect, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/dexie.db';
import { ApiClient } from '../services/api.client';
import { OfflinePdfService } from '../services/offline-pdf.service';
import { SyncManager } from '../sync/sync-manager';
import { EditOrderModal } from '../components/orders/EditOrderModal';
import { WarehousePickingModal } from '../components/orders/WarehousePickingModal';
import {
  ChevronLeft,
  ChevronRight,
  Search,
  FileText,
  MessageSquare,
  Edit2,
  Ban,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Truck,
  X,
} from 'lucide-react';

interface MonthlyOrdersPageProps {
  onOpenLedger?: (customerId: string) => void;
}

function formatMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map((n) => parseInt(n, 10));
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
}

function shiftMonth(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map((n) => parseInt(n, 10));
  const d = new Date(y, m - 1 + delta, 1);
  return formatMonthKey(d);
}

export const MonthlyOrdersPage: React.FC<MonthlyOrdersPageProps> = () => {
  const [month, setMonth] = useState<string>(() => formatMonthKey(new Date()));
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CONFIRMED' | 'CANCELLED'>('ALL');
  const [search, setSearch] = useState('');
  const [serverData, setServerData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingOrder, setEditingOrder] = useState<any | null>(null);
  const [isPickingOpen, setIsPickingOpen] = useState(false);
  const [cancellingOrder, setCancellingOrder] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  const localOrders = useLiveQuery(() => db.orders_local.toArray(), [], []);
  const localCustomers = useLiveQuery(() => db.customers.toArray(), [], []);

  const fetchMonthly = async (targetMonth = month) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await ApiClient.get(`/orders/monthly?month=${encodeURIComponent(targetMonth)}`);
      setServerData(data);
    } catch (err: any) {
      setError(err.message || 'Sin conexión: mostrando notas guardadas localmente en la tablet.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchMonthly(month);
  }, [month]);

  // Unificar notas del servidor con notas locales aún pendientes de sincronizar del mismo mes
  const mergedOrders = useMemo(() => {
    const customerMap = new Map((localCustomers || []).map((c) => [c.id, c]));
    const serverOrders: any[] = serverData?.orders || [];
    const serverIds = new Set(serverOrders.map((o) => o.id));

    const pendingLocals = (localOrders || [])
      .filter((lo) => !serverIds.has(lo.id) && lo.createdOfflineAt?.slice(0, 7) === month)
      .map((lo) => ({
        ...lo,
        status: lo.status || 'CONFIRMED',
        isLocalOnly: true,
        customer: customerMap.get(lo.customerId) || {
          id: lo.customerId,
          code: '—',
          businessName: 'Salón local',
        },
      }));

    let combined = [...pendingLocals, ...serverOrders];

    if (statusFilter !== 'ALL') {
      combined = combined.filter((o) => o.status === statusFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      combined = combined.filter(
        (o) =>
          (o.officialNumber || '').toLowerCase().includes(q) ||
          (o.tempCode || '').toLowerCase().includes(q) ||
          (o.customer?.businessName || '').toLowerCase().includes(q) ||
          (o.customer?.code || '').toLowerCase().includes(q) ||
          (o.notes || '').toLowerCase().includes(q),
      );
    }

    return combined;
  }, [serverData, localOrders, localCustomers, month, statusFilter, search]);

  const summary = serverData?.summary;

  const handleOpenPdf = async (order: any) => {
    try {
      if (order.isLocalOnly) {
        const cust = (localCustomers || []).find((c) => c.id === order.customerId);
        const url = OfflinePdfService.generateOrderPdfUrl(order, cust);
        window.open(url, '_blank');
      } else {
        await ApiClient.openAuthenticatedPdf(`/orders/${order.id}/pdf`);
      }
    } catch {
      if (order.publicPdfUrl) {
        window.open(order.publicPdfUrl, '_blank');
      } else {
        const cust = (localCustomers || []).find((c) => c.id === order.customerId);
        const url = OfflinePdfService.generateOrderPdfUrl(order, cust);
        window.open(url, '_blank');
      }
    }
  };

  const handleWhatsApp = (order: any) => {
    if (order.whatsappClickToChatUrl) {
      window.open(order.whatsappClickToChatUrl, '_blank');
      return;
    }
    const phone = (order.customer?.phoneWhatsapp || '').replace(/\D/g, '');
    const cleanPhone = phone.length === 9 ? `34${phone}` : phone;
    const text = encodeURIComponent(
      `Hola *${order.customer?.businessName || 'Salón'}*, te enviamos la Nota de Pedido *${order.officialNumber || order.tempCode}* de *AlmeriaBeauty*.\n\n` +
        `📦 *Total Albarán (IVA incl.):* ${Number(order.totalAmount).toFixed(2)} €\n` +
        `💶 *Entregado en mano:* ${Number(order.paidAmount).toFixed(2)} €\n` +
        `📊 *Saldo en Cuenta Corriente:* ${Number(order.customerResultingBalance).toFixed(2)} €`,
    );
    window.open(
      cleanPhone ? `https://wa.me/${cleanPhone}?text=${text}` : `https://api.whatsapp.com/send?text=${text}`,
      '_blank',
    );
  };

  const handleConfirmCancel = async () => {
    if (!cancellingOrder) return;
    setIsCancelling(true);
    try {
      await ApiClient.post(`/orders/${cancellingOrder.id}/cancel`, {
        reason: cancelReason.trim() || 'Anulada desde el listado mensual',
      });
      setCancellingOrder(null);
      setCancelReason('');
      await fetchMonthly(month);
      SyncManager.syncBootstrap().catch(() => {});
    } catch (err: any) {
      alert(err.message || 'No se pudo anular la nota.');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-canvas overflow-hidden p-3 sm:p-5 pb-20 md:pb-5 space-y-4">
      {/* Cabecera con selector mensual */}
      <div className="bg-surface p-4 rounded-2xl border border-border shadow-card flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div>
          <h1 className="text-lg sm:text-xl font-black text-ink-primary tracking-tight">
            Notas de Pedido del Mes
          </h1>
          <p className="text-xs text-ink-secondary mt-0.5">
            Seguimiento secuencial (#1, #2, #3...). Las notas anuladas conservan su número y quedan visibles para control.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-canvas border border-border rounded-xl p-1">
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
              className="w-8 h-8 rounded-lg hover:bg-surface flex items-center justify-center text-ink-primary transition"
              title="Mes anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3 text-xs sm:text-sm font-extrabold text-ink-primary capitalize min-w-[145px] text-center">
              {formatMonthLabel(month)}
            </span>
            <button
              type="button"
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
              className="w-8 h-8 rounded-lg hover:bg-surface flex items-center justify-center text-ink-primary transition"
              title="Mes siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsPickingOpen(true)}
            className="h-10 px-3.5 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition active:scale-95"
            title="Ver total físico de productos a preparar para la ruta"
          >
            <Truck className="w-4 h-4" />
            <span>Hoja de Carga</span>
          </button>

          <button
            type="button"
            onClick={() => fetchMonthly(month)}
            disabled={isLoading}
            className="h-10 px-3 rounded-xl bg-canvas border border-border text-ink-secondary hover:text-ink-primary text-xs font-bold flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-coral-500' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* KPIs del Mes */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 shrink-0">
          <div className="bg-surface p-3 rounded-xl border border-border shadow-card">
            <span className="text-[10px] font-bold uppercase text-ink-muted block">Notas Activas</span>
            <span className="text-xl font-black font-mono text-ink-primary">{summary.activeOrders}</span>
          </div>
          <div className="bg-surface p-3 rounded-xl border border-border shadow-card">
            <span className="text-[10px] font-bold uppercase text-red-600 block">Anuladas</span>
            <span className="text-xl font-black font-mono text-red-600">{summary.cancelledOrders}</span>
          </div>
          <div className="bg-surface p-3 rounded-xl border border-border shadow-card">
            <span className="text-[10px] font-bold uppercase text-ink-muted block">Base Imponible</span>
            <span className="text-lg font-black font-mono text-ink-primary">{summary.subtotalGross} €</span>
          </div>
          <div className="bg-surface p-3 rounded-xl border border-border shadow-card">
            <span className="text-[10px] font-bold uppercase text-ink-muted block">IVA (21%)</span>
            <span className="text-lg font-black font-mono text-ink-secondary">{summary.vatAmount} €</span>
          </div>
          <div className="bg-surface p-3 rounded-xl border border-coral-200 shadow-card">
            <span className="text-[10px] font-bold uppercase text-coral-600 block">Total Mes</span>
            <span className="text-lg font-black font-mono text-coral-700">{summary.totalAmount} €</span>
          </div>
          <div className="bg-surface p-3 rounded-xl border border-amber-200 shadow-card">
            <span className="text-[10px] font-bold uppercase text-amber-700 block">Pendiente Cobro</span>
            <span className="text-lg font-black font-mono text-amber-800">{summary.pendingAmount} €</span>
          </div>
        </div>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-ink-muted absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por número de nota, salón o notas..."
            className="w-full h-10 pl-9 pr-3 bg-surface border border-border rounded-xl text-xs font-medium text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-surface p-1 rounded-xl border border-border">
          {([
            { id: 'ALL', label: 'Todas' },
            { id: 'CONFIRMED', label: 'Activas' },
            { id: 'CANCELLED', label: 'Anuladas' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                statusFilter === tab.id
                  ? 'bg-coral-500 text-white shadow-sm'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Listado de Notas del Mes */}
      <div className="flex-1 overflow-y-auto space-y-2.5">
        {isLoading && mergedOrders.length === 0 ? (
          <div className="py-16 text-center text-xs text-ink-muted">Cargando notas del mes...</div>
        ) : mergedOrders.length === 0 ? (
          <div className="py-16 text-center bg-surface rounded-2xl border border-border text-ink-muted">
            <FileText className="w-10 h-10 mx-auto mb-2 text-ink-muted/40" />
            <p className="font-bold text-sm text-ink-primary">No hay notas de pedido en {formatMonthLabel(month)}</p>
            <p className="text-xs mt-1">Cuando emitas pedidos aparecerán aquí ordenados secuencialmente.</p>
          </div>
        ) : (
          mergedOrders.map((order) => {
            const isCancelled = order.status === 'CANCELLED';
            const hasPhone = Boolean(order.customer?.phoneWhatsapp && order.customer.phoneWhatsapp.trim());
            const seqLabel = order.monthlySequence
              ? `#${String(order.monthlySequence).padStart(3, '0')}`
              : order.isLocalOnly
              ? 'LOCAL'
              : '#';

            return (
              <div
                key={order.id}
                className={`bg-surface rounded-2xl border p-4 shadow-card transition ${
                  isCancelled ? 'border-red-200 bg-red-50/30 opacity-85' : 'border-border hover:border-border-strong'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {/* Bloque izquierdo: Número secuencial + Salón */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className={`px-2.5 py-2 rounded-xl font-mono text-center shrink-0 border ${
                        isCancelled
                          ? 'bg-red-100 text-red-800 border-red-200 line-through'
                          : 'bg-coral-50 text-coral-700 border-coral-200'
                      }`}
                    >
                      <span className="text-sm font-black block leading-none">{seqLabel}</span>
                      <span className="text-[9px] font-bold block mt-1 opacity-75">
                        {order.officialNumber || order.tempCode}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className={`font-extrabold text-sm text-ink-primary truncate ${isCancelled ? 'line-through text-ink-secondary' : ''}`}>
                          {order.customer?.businessName || 'Salón'}
                        </h3>
                        {isCancelled ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-red-600 text-white">
                            <XCircle className="w-3 h-3" />
                            ANULADA
                          </span>
                        ) : order.isLocalOnly ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            <Clock className="w-3 h-3" />
                            Pendiente Sync
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-safe-bg text-safe border border-safe/20">
                            <CheckCircle2 className="w-3 h-3" />
                            Activa
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-ink-secondary mt-0.5">
                        {new Date(order.createdOfflineAt).toLocaleString('es-ES', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {order.items?.length || 0} líneas
                        {order.customer?.city ? ` · ${order.customer.city}` : ''}
                      </p>

                      {isCancelled && order.cancelReason && (
                        <p className="text-[11px] text-red-700 font-semibold mt-1">
                          Motivo anulación: {order.cancelReason}
                        </p>
                      )}
                      {order.notes && !isCancelled && (
                        <p className="text-[11px] text-ink-muted mt-1 truncate">Nota: {order.notes}</p>
                      )}
                    </div>
                  </div>

                  {/* Bloque derecho: Importes Base + IVA + Total */}
                  <div className="text-right shrink-0">
                    <span
                      className={`text-lg font-black font-mono block tabular-nums ${
                        isCancelled ? 'line-through text-red-600' : 'text-ink-primary'
                      }`}
                    >
                      {Number(order.totalAmount).toFixed(2)} €
                    </span>
                    <span className="text-[10px] text-ink-muted font-mono block">
                      Base {Number(order.subtotalGross).toFixed(2)} € + IVA {Number(order.vatAmount ?? 0).toFixed(2)} €
                    </span>
                    {!isCancelled && Number(order.pendingAmount) > 0 && (
                      <span className="text-[10px] font-bold text-amber-700 font-mono block mt-0.5">
                        Pendiente: {Number(order.pendingAmount).toFixed(2)} €
                      </span>
                    )}
                  </div>
                </div>

                {/* Barra de Acciones */}
                <div className="mt-3 pt-3 border-t border-border/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleOpenPdf(order)}
                      className="h-9 px-3 rounded-xl bg-canvas hover:bg-surface-muted border border-border text-ink-primary text-xs font-bold flex items-center gap-1.5 transition"
                    >
                      <FileText className="w-3.5 h-3.5 text-coral-600" />
                      <span>PDF / Imprimir</span>
                    </button>

                    {!isCancelled && (
                      <button
                        type="button"
                        onClick={() => handleWhatsApp(order)}
                        className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
                          hasPhone
                            ? 'bg-safe-bg hover:bg-safe hover:text-white text-safe border border-safe/30'
                            : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                        }`}
                        title={
                          hasPhone
                            ? `Enviar por WhatsApp a ${order.customer.phoneWhatsapp}`
                            : 'Cliente sin teléfono guardado: abrirá selector de WhatsApp'
                        }
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{hasPhone ? 'WhatsApp' : 'WhatsApp (sin tel.)'}</span>
                      </button>
                    )}
                  </div>

                  {!isCancelled && !order.isLocalOnly && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingOrder(order)}
                        className="h-9 px-3 rounded-xl bg-coral-50 hover:bg-coral-100 border border-coral-200 text-coral-700 text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Editar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setCancellingOrder(order);
                          setCancelReason('');
                        }}
                        className="h-9 px-3 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-1.5 transition"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        <span>Anular</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Hoja de Carga / Picking para preparación de ruta */}
      {isPickingOpen && (
        <WarehousePickingModal
          monthLabel={formatMonthLabel(month)}
          orders={mergedOrders}
          onClose={() => setIsPickingOpen(false)}
        />
      )}

      {/* Modal Edición Directa */}
      {editingOrder && (
        <EditOrderModal
          order={editingOrder}
          onSaved={() => {
            setEditingOrder(null);
            fetchMonthly(month);
          }}
          onClose={() => setEditingOrder(null)}
        />
      )}

      {/* Modal Confirmación Anulación */}
      {cancellingOrder && (
        <div className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-surface rounded-2xl shadow-floating max-w-md w-full border border-red-200 overflow-hidden">
            <div className="bg-red-600 text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-extrabold text-sm flex items-center gap-2">
                <Ban className="w-4 h-4" />
                Anular Nota {cancellingOrder.officialNumber}
              </h3>
              <button
                type="button"
                onClick={() => setCancellingOrder(null)}
                className="p-1 text-red-100 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-ink-secondary leading-relaxed">
                La nota de <strong className="text-ink-primary">{cancellingOrder.customer?.businessName}</strong> por{' '}
                <strong className="font-mono text-ink-primary">{Number(cancellingOrder.totalAmount).toFixed(2)} €</strong>{' '}
                quedará marcada como <strong className="text-red-600">ANULADA</strong> conservando su número correlativo del mes, y se reversará su cargo en la cuenta corriente.
              </p>
              <div>
                <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
                  Motivo de anulación
                </label>
                <input
                  type="text"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Ej: Pedido cancelado por el salón antes del viernes"
                  className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-red-500"
                  autoFocus
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancellingOrder(null)}
                  disabled={isCancelling}
                  className="h-10 px-4 rounded-xl border border-border text-xs font-bold text-ink-secondary"
                >
                  Volver
                </button>
                <button
                  type="button"
                  onClick={handleConfirmCancel}
                  disabled={isCancelling}
                  className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
                >
                  {isCancelling ? 'Anulando...' : 'Confirmar Anulación'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
