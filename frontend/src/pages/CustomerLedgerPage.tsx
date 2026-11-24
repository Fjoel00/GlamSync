import React, { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, LocalCustomer } from '../db/dexie.db';
import { ApiClient } from '../services/api.client';
import { StandalonePaymentModal } from '../components/customers/StandalonePaymentModal';
import { ArrowLeft, Banknote, ShoppingBag, FileText, RefreshCw, AlertCircle, Building2 } from 'lucide-react';
import Decimal from 'decimal.js';

interface CustomerLedgerPageProps {
  customerId: string;
  onBack: () => void;
  onSelectCustomerForOrder: (customerId: string) => void;
}

export const CustomerLedgerPage: React.FC<CustomerLedgerPageProps> = ({
  customerId,
  onBack,
  onSelectCustomerForOrder,
}) => {
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);

  const customer = useLiveQuery(() => db.customers.get(customerId), [customerId]);
  const localOrders = useLiveQuery(
    () => db.orders_local.where('customerId').equals(customerId).reverse().sortBy('createdOfflineAt'),
    [customerId],
  );

  const fetchLedger = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await ApiClient.get(`/customers/${customerId}/ledger?limit=100`);
      setLedgerData(data);
    } catch (err: any) {
      setError(err.message || 'No se pudo conectar con el servidor para consultar el histórico.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLedger();
  }, [customerId]);

  const currentDebt = customer
    ? new Decimal(customer.currentBalance || 0).plus(new Decimal(customer.pendingLocalDelta || 0))
    : new Decimal(0);

  return (
    <div className="flex-1 flex flex-col bg-canvas overflow-hidden p-3 sm:p-5 pb-20 md:pb-5">
      {/* Barra Superior con Botón Volver */}
      <div className="bg-surface p-4 rounded-2xl shadow-card border border-border mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2.5 bg-canvas hover:bg-surface-muted active:scale-95 text-ink-secondary rounded-xl border border-border transition"
            title="Volver a lista de salones"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base sm:text-lg font-bold text-ink-primary leading-tight">
                {customer?.businessName || 'Cargando...'}
              </h2>
              {customer?.code && (
                <span className="font-mono text-xs font-bold text-coral-600 bg-coral-50 border border-coral-200 px-2 py-0.5 rounded-lg">
                  {customer.code}
                </span>
              )}
            </div>
            <p className="text-xs text-ink-secondary mt-0.5">
              <span>{customer?.city || 'Almería'}</span>
              {customer?.zone && <span> • {customer.zone}</span>}
              {customer?.contactName && <span> • Contacto: {customer.contactName}</span>}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsPaymentOpen(true)}
            className="h-11 px-4 bg-safe hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition"
          >
            <Banknote className="w-4 h-4" />
            <span>Registrar Cobro</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectCustomerForOrder(customerId)}
            className="h-11 px-4 bg-coral-500 hover:bg-coral-600 active:scale-95 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Nuevo Albarán</span>
          </button>
        </div>
      </div>

      {/* Tarjeta de Saldo Consolidado */}
      <div className="bg-obsidian text-white p-5 rounded-2xl shadow-card border border-obsidian-border mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-xs text-ink-muted font-bold uppercase tracking-wider block">
            Saldo Total Acumulado en Cuenta Corriente
          </span>
          <div className="flex items-baseline gap-3 mt-1">
            <span className="text-3xl font-black font-mono text-white tabular-nums">
              {currentDebt.toFixed(2)} €
            </span>
            {customer && new Decimal(customer.pendingLocalDelta || 0).abs().greaterThan(0) && (
              <span className="text-xs text-amber-300 font-semibold bg-amber-950/80 px-2 py-0.5 rounded-full border border-amber-600/50">
                (Incluye delta offline de {customer.pendingLocalDelta} €)
              </span>
            )}
          </div>
        </div>

        {customer && new Decimal(customer.creditLimit || 0).greaterThan(0) && (
          <div className="text-right">
            <span className="text-xs text-ink-muted block font-semibold uppercase tracking-wider">
              Límite de Crédito Concedido
            </span>
            <span className="text-lg font-bold font-mono text-slate-200 tabular-nums">
              {Number(customer.creditLimit).toFixed(2)} €
            </span>
          </div>
        )}
      </div>

      {/* Tabla del Libro Mayor (Auditoría Debe / Haber) */}
      <div className="flex-1 bg-surface rounded-2xl shadow-card border border-border overflow-hidden flex flex-col">
        <div className="p-3.5 border-b border-border bg-canvas flex items-center justify-between">
          <h3 className="font-bold text-xs text-ink-primary uppercase tracking-wider">
            Movimientos Contables Auditables (Libro Mayor)
          </h3>
          <button
            onClick={fetchLedger}
            className="p-1.5 text-ink-muted hover:text-ink-primary rounded-lg transition"
            title="Refrescar movimientos"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {isLoading && !ledgerData ? (
            <div className="py-16 text-center text-ink-muted text-xs">Cargando movimientos...</div>
          ) : error && (!ledgerData || ledgerData.entries?.length === 0) ? (
            <div className="p-6 text-center">
              <p className="text-xs text-amber-700 font-bold mb-3">{error}</p>
              <p className="text-xs text-ink-secondary mb-4">
                Mostrando albaranes y cobros guardados en esta tablet offline:
              </p>
              <div className="divide-y divide-border text-left max-w-lg mx-auto">
                {localOrders?.map((lo) => (
                  <div key={lo.id} className="py-2.5 flex justify-between text-xs">
                    <div>
                      <strong className="text-ink-primary block font-mono">
                        {lo.officialNumber || lo.tempCode}
                      </strong>
                      <span className="text-ink-secondary">
                        {new Date(lo.createdOfflineAt).toLocaleString('es-ES')}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-coral-600 font-bold font-mono block tabular-nums">
                        +{Number(lo.totalAmount).toFixed(2)} €
                      </span>
                      {new Decimal(lo.paidAmount).greaterThan(0) && (
                        <span className="text-safe font-bold font-mono block tabular-nums">
                          -{Number(lo.paidAmount).toFixed(2)} €
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : ledgerData?.entries?.length === 0 ? (
            <div className="py-16 text-center text-ink-muted text-xs">
              No hay movimientos contables registrados para este cliente.
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-canvas text-[11px] font-bold text-ink-secondary uppercase border-b border-border">
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-4">Concepto / Comprobante</th>
                  <th className="py-3 px-4 text-right">Debe (+)</th>
                  <th className="py-3 px-4 text-right">Haber (-)</th>
                  <th className="py-3 px-4 text-right">Saldo Acumulado</th>
                  <th className="py-3 px-4 text-center">Comprobante</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border text-xs">
                {ledgerData.entries.map((entry: any) => {
                  const isDebit = new Decimal(entry.debit).greaterThan(0);
                  return (
                    <tr key={entry.id} className="hover:bg-canvas transition">
                      <td className="py-3 px-4 font-mono text-ink-secondary whitespace-nowrap">
                        {new Date(entry.occurredAt).toLocaleString('es-ES')}
                      </td>
                      <td className="py-3 px-4 font-medium text-ink-primary">
                        {entry.description}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-coral-600 tabular-nums">
                        {isDebit ? `${Number(entry.debit).toFixed(2)} €` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-safe tabular-nums">
                        {!isDebit ? `${Number(entry.credit).toFixed(2)} €` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-black text-ink-primary tabular-nums">
                        {Number(entry.runningBalance).toFixed(2)} €
                      </td>
                      <td className="py-3 px-4 text-center">
                        {entry.orderNote?.publicToken && (
                          <a
                            href={`/api/v1/public/comprobantes/${entry.orderNote.publicToken}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-coral-600 hover:text-coral-700 bg-coral-50 border border-coral-200 px-2 py-0.5 rounded-md"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {isPaymentOpen && customer && (
        <StandalonePaymentModal
          customer={customer}
          onPaymentSuccess={() => {
            setIsPaymentOpen(false);
            fetchLedger();
          }}
          onClose={() => setIsPaymentOpen(false)}
        />
      )}
    </div>
  );
};
