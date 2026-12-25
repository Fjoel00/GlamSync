import React, { useState } from 'react';
import { ApiClient } from '../../services/api.client';
import { KeyRound, X, CheckCircle2, AlertCircle } from 'lucide-react';

interface ChangePasswordModalProps {
  onClose: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ onClose }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 10) {
      setError('La nueva contraseña debe tener al menos 10 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }

    setIsSubmitting(true);
    try {
      await ApiClient.post('/auth/change-password', {
        currentPassword,
        newPassword,
      });
      setSuccess(true);
    } catch (err: any) {
      setError(err.message || 'No se pudo actualizar la contraseña.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-obsidian/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-surface rounded-2xl shadow-floating max-w-md w-full border border-border overflow-hidden">
        <div className="bg-ink-primary text-white px-5 py-3.5 flex items-center justify-between">
          <h3 className="font-extrabold text-sm flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-coral-200" />
            <span>Cambiar Contraseña</span>
          </h3>
          <button type="button" onClick={onClose} className="p-1 text-slate-300 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {success ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-safe-bg text-safe flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <p className="text-sm font-bold text-ink-primary">Contraseña actualizada con éxito</p>
            <p className="text-xs text-ink-secondary">
              Tu nueva contraseña ya está activa para próximos inicios de sesión.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full h-11 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold"
            >
              Cerrar
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
            <div>
              <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
                Contraseña actual
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
                Nueva contraseña (mín. 10 caracteres)
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase text-ink-secondary mb-1">
                Confirmar nueva contraseña
              </label>
              <input
                type="password"
                required
                minLength={10}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full h-10 px-3 bg-canvas border border-border rounded-xl text-xs text-ink-primary focus:outline-none focus:ring-2 focus:ring-coral-500"
              />
            </div>

            {error && (
              <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="h-10 px-4 rounded-xl border border-border text-xs font-bold text-ink-secondary"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-10 px-4 rounded-xl bg-coral-500 hover:bg-coral-600 text-white text-xs font-bold disabled:opacity-50"
              >
                {isSubmitting ? 'Guardando...' : 'Guardar Contraseña'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
