import React, { useState } from 'react';
import { useAuthStore } from '../store/auth.store';
import { ApiClient } from '../services/api.client';
import { SyncManager } from '../sync/sync-manager';
import { LogIn, Sparkles, User, ShieldAlert, ChevronDown } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { setSession } = useAuthStore();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsLoading(true);
    setError(null);

    try {
      const data = await ApiClient.post('/auth/login', { email, password });
      setSession(data.accessToken, data.user);
      SyncManager.syncAll().catch(() => {});
    } catch (err: any) {
      setError(err.message || 'Error al iniciar sesión');
    } finally {
      setIsLoading(false);
    }
  };

  const loginWithDemo = (demoEmail: string, demoPass: string) => {
    setEmail(demoEmail);
    setPassword(demoPass);
    setIsLoading(true);
    setError(null);
    ApiClient.post('/auth/login', { email: demoEmail, password: demoPass })
      .then((data) => {
        setSession(data.accessToken, data.user);
        SyncManager.syncAll().catch(() => {});
      })
      .catch((err) => setError(err.message))
      .finally(() => setIsLoading(false));
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="bg-surface rounded-3xl shadow-floating max-w-md w-full p-7 sm:p-9 border border-border animate-in fade-in zoom-in-95 duration-200">
        <div className="text-center mb-8">
          <img src="/icons/glamsync-minimal-512.png" alt="" className="h-20 w-20 rounded-2xl bg-obsidian object-cover mx-auto mb-4 shadow-sm" />
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-3xl font-extrabold text-ink-primary tracking-tight">Glam<span className="text-coral-600">Sync</span></h1>
          </div>
          <p className="text-sm text-ink-secondary font-medium mt-2">
            El espacio de trabajo de Almeriabeauty.
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs font-semibold text-red-700 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-500 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1.5">
              Correo electrónico
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="vendedor1@almeriabeauty.es"
              className="w-full h-12 px-3.5 bg-canvas border border-border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-ink-primary uppercase tracking-wider mb-1.5">
              Contraseña
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-12 px-3.5 bg-canvas border border-border rounded-xl text-sm font-medium focus:outline-none focus:ring-2 focus:ring-coral-500 text-ink-primary"
              required
            />
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-12 bg-coral-500 hover:bg-coral-600 active:scale-[0.99] text-white font-bold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-50 mt-2"
          >
            <LogIn className="w-4 h-4" />
            <span>{isLoading ? 'Iniciando...' : 'Iniciar sesión'}</span>
          </button>
        </form>

        {/* Acceso Rápido Demo: SOLO visible cuando VITE_SHOW_DEMO_LOGIN=true (desactivado en producción) */}
        {import.meta.env.VITE_SHOW_DEMO_LOGIN === 'true' && (
          <details className="group mt-7 border-t border-border pt-4">
            <summary className="flex cursor-pointer items-center justify-between rounded-lg px-1 py-1 text-xs font-semibold text-ink-secondary hover:text-coral-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500">
              Accesos de prueba <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => loginWithDemo('vendedor1@almeriabeauty.es', 'Vendedor123!')}
                className="p-3 bg-canvas hover:bg-surface-muted active:scale-95 text-ink-primary rounded-xl text-xs font-bold text-left transition flex items-center gap-2.5 border border-border"
              >
                <User className="w-4 h-4 text-coral-500 shrink-0" />
                <div>
                  <span className="block leading-tight font-black">Agente 76</span>
                  <span className="text-[10px] text-ink-secondary">Vendedor Demo</span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => loginWithDemo('admin@almeriabeauty.es', 'Admin123!')}
                className="p-3 bg-canvas hover:bg-surface-muted active:scale-95 text-ink-primary rounded-xl text-xs font-bold text-left transition flex items-center gap-2.5 border border-border"
              >
                <Sparkles className="w-4 h-4 text-coral-500 shrink-0" />
                <div>
                  <span className="block leading-tight font-black">Administración</span>
                  <span className="text-[10px] text-ink-secondary">Gestor Central</span>
                </div>
              </button>
            </div>
          </details>
        )}
      </div>
    </div>
  );
};
