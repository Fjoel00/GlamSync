import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, LocalCustomer } from '../../db/dexie.db';
import { useCartStore } from '../../store/cart.store';
import { Search, UserCheck, AlertTriangle, ShieldCheck, ChevronDown, BookOpen } from 'lucide-react';
import Decimal from 'decimal.js';
import { getCustomerCompleteness } from '../../utils/customer-completeness';

interface CustomerSelectorBarProps {
  onOpenLedger: (customerId: string) => void;
}

export const CustomerSelectorBar: React.FC<CustomerSelectorBarProps> = ({ onOpenLedger }) => {
  const { selectedCustomerId, setSelectedCustomerId } = useCartStore();
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const customers = useLiveQuery(() => db.customers.toArray(), [], []);

  const selectedCustomer = customers?.find((c) => c.id === selectedCustomerId);
  const selectedCompleteness = selectedCustomer ? getCustomerCompleteness(selectedCustomer) : null;

  // Calcular saldo optimista actual: server + delta local
  const currentTotalDebt = selectedCustomer
    ? new Decimal(selectedCustomer.currentBalance || 0).plus(new Decimal(selectedCustomer.pendingLocalDelta || 0))
    : new Decimal(0);

  const creditLimit = selectedCustomer ? new Decimal(selectedCustomer.creditLimit || 0) : new Decimal(0);
  const exceedsLimit = creditLimit.greaterThan(0) && currentTotalDebt.greaterThan(creditLimit);

  const filteredCustomers = (customers || []).filter((c) => {
    if (!searchTerm.trim()) return true;
    const term = searchTerm.toLowerCase();
    return (
      c.businessName.toLowerCase().includes(term) ||
      (c.contactName && c.contactName.toLowerCase().includes(term)) ||
      c.code.toLowerCase().includes(term) ||
      (c.city && c.city.toLowerCase().includes(term))
    );
  });

  return (
    <div className="bg-surface border-b border-border px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-card relative z-20">
      {/* Selector de Cliente */}
      <div className="relative flex-1 min-w-[280px] max-w-xl">
        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="w-full h-11 bg-canvas border border-border rounded-xl px-3.5 flex items-center justify-between text-left hover:bg-surface-muted transition focus:outline-none focus:ring-2 focus:ring-coral-500"
        >
          <div className="flex items-center gap-2.5 truncate">
            <UserCheck className="w-4 h-4 text-coral-500 shrink-0" />
            {selectedCustomer ? (
              <div className="truncate">
                <span className="font-bold text-ink-primary text-xs sm:text-sm">{selectedCustomer.businessName}</span>
                <span className="text-[11px] text-ink-secondary ml-2 font-medium">
                  ({selectedCustomer.code} • {selectedCustomer.city || 'Almería'})
                </span>
              </div>
            ) : (
              <span className="text-ink-muted font-medium text-xs sm:text-sm">Seleccionar Salón / Cliente...</span>
            )}
          </div>
          <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" />
        </button>

        {/* Dropdown de Clientes */}
        {isOpen && (
          <div className="absolute top-13 left-0 w-full bg-surface border border-border rounded-xl shadow-floating overflow-hidden z-30">
            <div className="p-2 border-b border-border bg-canvas flex items-center gap-2">
              <Search className="w-4 h-4 text-ink-muted ml-2 shrink-0" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por nombre, localidad, contacto..."
                className="w-full py-1.5 px-2 bg-transparent text-xs sm:text-sm text-ink-primary focus:outline-none"
                autoFocus
              />
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-border">
              {filteredCustomers.length === 0 ? (
                <div className="p-4 text-center text-xs text-ink-muted">No se encontraron salones o clientes.</div>
              ) : (
                filteredCustomers.map((c) => {
                  const debt = new Decimal(c.currentBalance || 0).plus(new Decimal(c.pendingLocalDelta || 0));
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSelectedCustomerId(c.id);
                        setIsOpen(false);
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-canvas flex items-center justify-between transition"
                    >
                      <div className="min-w-0 flex-1 mr-2">
                        <p className="font-bold text-xs sm:text-sm text-ink-primary truncate">{c.businessName}</p>
                        <p className="text-[11px] text-ink-secondary flex items-center gap-1.5 mt-0.5">
                          <span className="font-mono text-coral-600 font-bold">{c.code}</span>
                          <span>•</span>
                          <span className="truncate">{c.city || 'Almería'}</span>
                          {c.zone && (
                            <>
                              <span>•</span>
                              <span className="text-ink-muted">{c.zone}</span>
                            </>
                          )}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`text-[11px] font-bold font-mono px-2 py-0.5 rounded-full ${
                            debt.greaterThan(0)
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-safe-bg text-safe border border-safe/30'
                          }`}
                        >
                          {debt.greaterThan(0) ? `${debt.toFixed(2)} €` : 'Al día (0 €)'}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Alerta de Deuda, Datos Faltantes y Estado de Cuenta Corriente */}
      {selectedCustomer && (
        <div className="flex items-center gap-2 flex-wrap">
          {selectedCompleteness && selectedCompleteness.isIncomplete && (
            <div
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-[11px] font-bold"
              title="Datos pendientes de completar en la ficha del salón"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Falta: {selectedCompleteness.missing.map((m) => m.label.replace('Sin ', '')).join(', ')}</span>
            </div>
          )}
          <div
            className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
              exceedsLimit
                ? 'bg-red-50 text-red-800 border-red-300 animate-pulse'
                : currentTotalDebt.greaterThan(0)
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-safe-bg text-safe border-safe/30'
            }`}
          >
            {exceedsLimit ? (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            ) : currentTotalDebt.greaterThan(0) ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-safe shrink-0" />
            )}
            <div>
              <span className="font-mono font-bold">
                {currentTotalDebt.greaterThan(0)
                  ? `DEUDA SALDO: ${currentTotalDebt.toFixed(2)} €`
                  : 'CLIENTE AL DÍA (0,00 €)'}
              </span>
              {creditLimit.greaterThan(0) && (
                <span className="text-[10px] text-ink-muted ml-1.5 font-normal hidden lg:inline">
                  (Límite: {creditLimit.toFixed(2)} €)
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenLedger(selectedCustomer.id)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-canvas hover:bg-surface-muted text-ink-secondary text-xs font-bold rounded-xl border border-border transition active:scale-95 shrink-0"
            title="Ver movimientos del Libro Mayor y Cta. Cte."
          >
            <BookOpen className="w-3.5 h-3.5 text-coral-500" />
            <span className="hidden sm:inline">Cta. Cte.</span>
          </button>
        </div>
      )}
    </div>
  );
};
