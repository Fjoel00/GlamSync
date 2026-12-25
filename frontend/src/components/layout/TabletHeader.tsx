import React, { useState } from 'react';
import { SyncStatusBadge } from './SyncStatusBadge';
import { ChangePasswordModal } from './ChangePasswordModal';
import { useAuthStore } from '../../store/auth.store';
import { useCartStore } from '../../store/cart.store';
import { ShoppingBag, ClipboardList, Users, BarChart3, Package, LogOut, ChevronDown, UserRound, KeyRound } from 'lucide-react';

export type AppTab = 'pos' | 'orders' | 'customers' | 'reports' | 'catalog';

interface TabletHeaderProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export const TabletHeader: React.FC<TabletHeaderProps> = ({ currentTab, onSelectTab }) => {
  const { user, clearSession } = useAuthStore();
  const { items } = useCartStore();
  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const totalCartCount = items.reduce((acc, item) => acc + item.quantity, 0);
  const tabs = [
    { id: 'pos' as const, label: 'Nuevo Pedido', icon: ShoppingBag },
    { id: 'orders' as const, label: 'Notas del Mes', icon: ClipboardList },
    { id: 'customers' as const, label: 'Clientes', icon: Users },
    { id: 'reports' as const, label: 'Reportes', icon: BarChart3 },
    ...(user?.role === 'ADMIN' ? [{ id: 'catalog' as const, label: 'Catálogo', icon: Package }] : []),
  ];

  return (
    <header className="relative z-40 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-3 sm:px-5 select-none">
      <div className="flex min-w-0 items-center gap-4 lg:gap-8">
        <button type="button" onClick={() => onSelectTab('pos')} className="flex shrink-0 items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500" aria-label="GlamSync, ir a pedidos">
          <img src="/icons/glamsync-minimal-512.png" alt="" className="h-10 w-10 rounded-xl bg-obsidian object-cover" />
          <span className="hidden text-left sm:block">
            <span className="block text-base font-extrabold tracking-tight text-ink-primary">Glam<span className="text-coral-600">Sync</span></span>
            <span className="block text-[10px] font-medium text-ink-muted">ALMERIABEAUTY</span>
          </span>
        </button>

        <nav aria-label="Navegación principal" className="hidden items-center gap-1 rounded-xl bg-canvas p-1 md:flex">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => onSelectTab(id)} aria-current={currentTab === id ? 'page' : undefined} title={label}
              className={`relative flex h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500 ${currentTab === id ? 'bg-surface text-coral-600 shadow-card' : 'text-ink-secondary hover:bg-white hover:text-ink-primary'}`}>
              <Icon className="h-4 w-4" />
              <span className="hidden lg:inline">{label}</span>
              {id === 'pos' && totalCartCount > 0 && <span className="rounded-full bg-coral-100 px-1.5 text-[10px] font-bold text-coral-700">{totalCartCount}</span>}
            </button>
          ))}
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <SyncStatusBadge />
        <details className="relative hidden sm:block">
          <summary className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-border bg-surface px-2.5 text-ink-secondary hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500" aria-label="Menú de cuenta">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-coral-50 text-coral-600"><UserRound className="h-4 w-4" /></span>
            <ChevronDown className="h-4 w-4" />
          </summary>
          <div className="absolute right-0 top-full z-50 mt-2 w-56 rounded-2xl border border-border bg-surface p-2 shadow-floating">
            <div className="border-b border-border px-3 py-2">
              <p className="truncate text-sm font-bold text-ink-primary">{user?.fullName}</p>
              <p className="mt-1 text-xs text-ink-secondary">{user?.role === 'ADMIN' ? 'Administración' : 'Vendedor'} · {user?.devicePrefix}</p>
            </div>
            <button type="button" onClick={() => setIsChangePasswordOpen(true)} className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-ink-secondary hover:bg-canvas hover:text-ink-primary">
              <KeyRound className="h-4 w-4 text-coral-600" /> Cambiar contraseña
            </button>
            <button type="button" onClick={clearSession} className="mt-0.5 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-medium text-ink-secondary hover:bg-red-50 hover:text-red-700">
              <LogOut className="h-4 w-4" /> Cerrar sesión
            </button>
          </div>
        </details>
      </div>
      {isChangePasswordOpen && <ChangePasswordModal onClose={() => setIsChangePasswordOpen(false)} />}
    </header>
  );
};
