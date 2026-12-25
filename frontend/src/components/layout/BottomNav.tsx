import React from 'react';
import { ShoppingBag, ClipboardList, Users, BarChart3, Package, LogOut } from 'lucide-react';
import { useAuthStore } from '../../store/auth.store';
import { useCartStore } from '../../store/cart.store';
import { AppTab } from './TabletHeader';

interface BottomNavProps {
  currentTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({ currentTab, onSelectTab }) => {
  const { user, clearSession } = useAuthStore();
  const { items } = useCartStore();

  const totalCartCount = items.reduce((acc, it) => acc + it.quantity, 0);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-border md:hidden px-1 py-1.5 flex items-center justify-around shadow-floating safe-area-pb">
      <button
        onClick={() => onSelectTab('pos')}
        className={`relative flex flex-col items-center justify-center py-1 px-2 rounded-xl transition ${
          currentTab === 'pos' ? 'text-coral-600 font-bold' : 'text-ink-secondary hover:text-ink-primary'
        }`}
      >
        <div className="relative">
          <ShoppingBag className="w-5 h-5" />
          {totalCartCount > 0 && (
            <span className="absolute -top-1 -right-2 bg-coral-500 text-white text-[10px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
              {totalCartCount > 99 ? '99+' : totalCartCount}
            </span>
          )}
        </div>
        <span className="text-[10px] mt-0.5">Pedido</span>
      </button>

      <button
        onClick={() => onSelectTab('orders')}
        className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition ${
          currentTab === 'orders' ? 'text-coral-600 font-bold' : 'text-ink-secondary hover:text-ink-primary'
        }`}
      >
        <ClipboardList className="w-5 h-5" />
        <span className="text-[10px] mt-0.5">Mes</span>
      </button>

      <button
        onClick={() => onSelectTab('customers')}
        className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition ${
          currentTab === 'customers' ? 'text-coral-600 font-bold' : 'text-ink-secondary hover:text-ink-primary'
        }`}
      >
        <Users className="w-5 h-5" />
        <span className="text-[10px] mt-0.5">Clientes</span>
      </button>

      <button
        onClick={() => onSelectTab('reports')}
        className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition ${
          currentTab === 'reports' ? 'text-coral-600 font-bold' : 'text-ink-secondary hover:text-ink-primary'
        }`}
      >
        <BarChart3 className="w-5 h-5" />
        <span className="text-[10px] mt-0.5">Reportes</span>
      </button>

      {user?.role === 'ADMIN' ? (
        <button
          onClick={() => onSelectTab('catalog')}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl transition ${
            currentTab === 'catalog' ? 'text-coral-600 font-bold' : 'text-ink-secondary hover:text-ink-primary'
          }`}
        >
          <Package className="w-5 h-5" />
          <span className="text-[10px] mt-0.5">Catálogo</span>
        </button>
      ) : (
        <button
          onClick={clearSession}
          className="flex flex-col items-center justify-center py-1 px-2 rounded-xl text-ink-muted hover:text-red-500 transition"
        >
          <LogOut className="w-5 h-5" />
          <span className="text-[10px] mt-0.5">Salir</span>
        </button>
      )}
    </nav>
  );
};
