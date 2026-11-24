import React from 'react';
import { SyncStatusBadge } from './SyncStatusBadge';
import { useAuthStore } from '../../store/auth.store';
import { useCartStore } from '../../store/cart.store';
import { ShoppingBag, Users, BarChart3, Package, LogOut, ShieldCheck } from 'lucide-react';

interface TabletHeaderProps {
  currentTab: 'pos' | 'customers' | 'reports' | 'catalog';
  onSelectTab: (tab: 'pos' | 'customers' | 'reports' | 'catalog') => void;
}

export const TabletHeader: React.FC<TabletHeaderProps> = ({ currentTab, onSelectTab }) => {
  const { user, clearSession } = useAuthStore();
  const { items } = useCartStore();

  const totalCartCount = items.reduce((acc, it) => acc + it.quantity, 0);

  return (
    <header className="bg-obsidian text-white h-16 px-4 md:px-6 flex items-center justify-between border-b border-obsidian-border shrink-0 select-none">
      {/* Brand & Terminal Identifier */}
      <div className="flex items-center gap-6">
        <div
          className="flex items-center gap-3 cursor-pointer group"
          onClick={() => onSelectTab('pos')}
        >
          <div className="bg-gradient-to-br from-coral-500 to-coral-700 w-10 h-10 rounded-xl flex items-center justify-center font-black text-white text-base tracking-wider shadow-sm group-hover:scale-105 transition-transform">
            AB
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-bold text-sm md:text-base leading-tight tracking-wide text-white">
                ALMERIABEAUTY
              </h1>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-coral-500/20 text-coral-500 border border-coral-500/30">
                2.0
              </span>
            </div>
            <p className="text-[11px] text-ink-muted font-medium flex items-center gap-1.5">
              <span>Agente {user?.devicePrefix || '76'}</span>
              <span>&bull;</span>
              <span className="text-slate-300 truncate max-w-[140px] md:max-w-none">{user?.fullName}</span>
            </p>
          </div>
        </div>

        {/* Desktop / Tablet Navigation Pills */}
        <nav className="hidden md:flex items-center gap-1.5 bg-obsidian-surface p-1 rounded-xl border border-obsidian-border">
          <button
            onClick={() => onSelectTab('pos')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition ${
              currentTab === 'pos'
                ? 'bg-coral-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Nota de Pedido</span>
            {totalCartCount > 0 && (
              <span
                className={`ml-1 px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  currentTab === 'pos' ? 'bg-white text-coral-600' : 'bg-coral-500 text-white'
                }`}
              >
                {totalCartCount}
              </span>
            )}
          </button>

          <button
            onClick={() => onSelectTab('customers')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition ${
              currentTab === 'customers'
                ? 'bg-coral-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Clientes & Saldos</span>
          </button>

          <button
            onClick={() => onSelectTab('reports')}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition ${
              currentTab === 'reports'
                ? 'bg-coral-500 text-white shadow-sm'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Reportes 3+3</span>
          </button>

          {user?.role === 'ADMIN' && (
            <button
              onClick={() => onSelectTab('catalog')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs md:text-sm font-semibold transition ${
                currentTab === 'catalog'
                  ? 'bg-coral-500 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>Admin Catálogo</span>
            </button>
          )}
        </nav>
      </div>

      {/* Sync Badge, User Role & Exit */}
      <div className="flex items-center gap-3">
        <SyncStatusBadge />

        <div className="h-6 w-[1px] bg-obsidian-border hidden sm:block" />

        <button
          onClick={clearSession}
          className="p-2 text-ink-muted hover:text-red-400 hover:bg-white/5 rounded-xl transition"
          title="Cerrar Sesión"
        >
          <LogOut className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
};
