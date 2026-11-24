import React, { useState } from 'react';
import { LocalCustomer } from '../../db/dexie.db';
import { LocalPaymentRepository } from '../../db/repositories/local-payment.repo';
import { SyncManager } from '../../sync/sync-manager';
import { useAuthStore } from '../../store/auth.store';
import { Banknote, Landmark, CreditCard, FileText, CheckCircle2, X } from 'lucide-react';
import Decimal from 'decimal.js';

interface StandalonePaymentModalProps {
  customer: LocalCustomer;
  onPaymentSuccess: () => void;
  onClose: () => void;
}

export const StandalonePaymentModal: React.FC<StandalonePaymentModalProps> = ({
  customer,
  onPaymentSuccess,
  onClose,
}) => {
  const { user } = useAuthStore();
  const currentTotalDebt = new Decimal(customer.currentBalance || 0).plus(new Decimal(customer.pendingLocalDelta || 0));

  const [amount, setAmount] = useState<string>(currentTotalDebt.greaterThan(0) ? currentTotalDebt.toFixed(2) : '');
  const [paymentMethod, setPaymentMethod] = useState<string>('BANK_TRANSFER');
  const [reference, setReference] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountDec = new Decimal(amount || 0);
  const remainingDebt = currentTotalDebt.minus(amountDec);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!amountDec.isPositive() || amountDec.isZero()) {
      setError('El importe a cobrar debe ser superior a 0,00 €');
      return;
    }

    setIsSubmitting(true);
    try {
      await LocalPaymentRepository.savePaymentOffline({
        devicePrefix: user?.devicePrefix || '76',
        customerId: customer.id,
        amount: amountDec.toFixed(2),
        paymentMethod,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      });

      SyncManager.drainOutbox().catch(() => {});

      onPaymentSuccess();
    } catch (err: any) {
      setError(err.message || 'Error registrando cobro');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-surface rounded-2xl shadow-floating max-w-lg w-full border border-border overflow-hidden animate-in zoom-in-95 duration-150">
        <div className="bg-obsidian text-white px-5 sm:px-6 py-4 flex items-center justify-between border-b border-obsidian-border">
          <div>
            <h3 className="text-base font-bold">Registrar Cobro Posterior</h3>
            <p className="text-xs text-ink-muted mt-0.5">
              Salón: <strong className="text-white">{customer.businessName}</strong> ({customer.code})
            </p>
          </div>
          <button onClick={onClose} className="p-2 text-ink-muted hover:text-white rounded-lg transition">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div className="bg-canvas border border-border rounded-xl p-3.5 flex justify-between items-center text-xs">
            <span className="text-ink-secondary font-semibold uppercase tracking-wider">Deuda Actual del Salón:</span>
            <span className="text-base font-extrabold text-coral-600 font-mono tabular-nums">
              {currentTotalDebt.toFixed(2)} €
            </span>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="text-xs font-bold text-ink-primary uppercase tracking-wider">
                Importe del Cobro (€):
              </label>
              {currentTotalDebt.greaterThan(0) && (
                <button
                  type="button"
                  onClick={() => setAmount(currentTotalDebt.toFixed(2))}
                  className="text-xs font-bold text-coral-500 hover:text-coral-600 transition"
                >
                  Saldar Deuda Completa ({currentTotalDebt.toFixed(2)} €)
                </button>
              )}
            </div>
            <div className="relative">
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full h-12 pl-3.5 pr-8 bg-canvas border border-border rounded-xl font-mono text-xl font-bold text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
                required
                autoFocus
              />
              <span className="absolute right-3.5 top-3.5 text-xs font-bold text-ink-muted">€</span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1.5">
              Medio de Cobro:
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { key: 'CASH', label: 'Efectivo', icon: Banknote },
                { key: 'BANK_TRANSFER', label: 'Transferencia', icon: Landmark },
                { key: 'DEBIT_CARD', label: 'Tarjeta', icon: CreditCard },
                { key: 'CHECK', label: 'Talón', icon: FileText },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setPaymentMethod(m.key)}
                    className={`h-10 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold transition ${
                      paymentMethod === m.key
                        ? 'bg-obsidian text-white border-obsidian shadow-sm'
                        : 'bg-surface text-ink-primary border-border hover:bg-surface-muted'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
              Referencia / Documento:
            </label>
            <input
              type="text"
              placeholder="Ej: Nro. Transferencia bancaria, justificante..."
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1">
              Notas / Concepto:
            </label>
            <input
              type="text"
              placeholder="Ej: Cobro a cuenta de albaranes pendientes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-coral-500 text-ink-primary"
            />
          </div>

          {/* Saldo Resultante tras el cobro */}
          <div className="bg-safe-bg border border-safe/30 rounded-xl p-3 text-xs flex justify-between items-center">
            <span className="font-semibold text-emerald-900">NUEVO SALDO TRAS EL COBRO:</span>
            <span className="font-mono font-bold text-sm text-safe tabular-nums">
              {remainingDebt.toFixed(2)} €
            </span>
          </div>

          {error && <div className="p-3 bg-red-50 text-red-700 text-xs rounded-xl font-bold border border-red-200">{error}</div>}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-11 px-4 text-xs font-bold text-ink-secondary hover:bg-canvas rounded-xl transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 px-6 bg-safe hover:bg-emerald-700 active:scale-95 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmitting ? 'Registrando...' : 'CONFIRMAR COBRO'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
