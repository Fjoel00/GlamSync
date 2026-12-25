import React, { useState, useEffect } from 'react';
import { useAuthStore } from './store/auth.store';
import { useCartStore } from './store/cart.store';
import { SyncManager } from './sync/sync-manager';
import { LoginPage } from './pages/LoginPage';
import { TabletHeader, AppTab } from './components/layout/TabletHeader';
import { BottomNav } from './components/layout/BottomNav';
import { PosOrderBuilderPage } from './pages/PosOrderBuilderPage';
import { MonthlyOrdersPage } from './pages/MonthlyOrdersPage';
import { CustomersListPage } from './pages/CustomersListPage';
import { CustomerLedgerPage } from './pages/CustomerLedgerPage';
import { ReportsSalesVsBonifPage } from './pages/ReportsSalesVsBonifPage';
import { CatalogAdminPage } from './pages/CatalogAdminPage';

export const App: React.FC = () => {
  const { isAuthenticated } = useAuthStore();
  const { setSelectedCustomerId } = useCartStore();
  const [currentTab, setCurrentTab] = useState<AppTab>('pos');
  const [activeLedgerCustomerId, setActiveLedgerCustomerId] = useState<string | null>(null);

  useEffect(() => {
    SyncManager.init();
    if (isAuthenticated) {
      SyncManager.syncAll().catch(() => {});
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  const handleSelectCustomerForOrder = (customerId: string) => {
    setSelectedCustomerId(customerId);
    setActiveLedgerCustomerId(null);
    setCurrentTab('pos');
  };

  const handleOpenLedger = (customerId: string) => {
    setActiveLedgerCustomerId(customerId);
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-canvas overflow-hidden font-sans">
      <TabletHeader
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setActiveLedgerCustomerId(null);
          setCurrentTab(tab);
        }}
      />

      <main className="flex-1 flex overflow-hidden">
        {activeLedgerCustomerId ? (
          <CustomerLedgerPage
            customerId={activeLedgerCustomerId}
            onBack={() => setActiveLedgerCustomerId(null)}
            onSelectCustomerForOrder={handleSelectCustomerForOrder}
          />
        ) : (
          <>
            {currentTab === 'pos' && (
              <PosOrderBuilderPage onOpenLedger={handleOpenLedger} />
            )}
            {currentTab === 'orders' && (
              <MonthlyOrdersPage onOpenLedger={handleOpenLedger} />
            )}
            {currentTab === 'customers' && (
              <CustomersListPage
                onSelectCustomerForOrder={handleSelectCustomerForOrder}
                onOpenLedger={handleOpenLedger}
              />
            )}
            {currentTab === 'reports' && <ReportsSalesVsBonifPage />}
            {currentTab === 'catalog' && <CatalogAdminPage />}
          </>
        )}
      </main>

      <BottomNav
        currentTab={currentTab}
        onSelectTab={(tab) => {
          setActiveLedgerCustomerId(null);
          setCurrentTab(tab);
        }}
      />
    </div>
  );
};

export default App;
