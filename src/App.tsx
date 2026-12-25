/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Component, useState, type ErrorInfo, type ReactNode } from 'react';
import { AppShell } from './components/layout/AppShell';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ErpDataProvider } from './context/ErpDataContext';
import { ToastProvider } from './context/ToastContext';
import { ApprovalsPage } from './pages/ApprovalsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { ChallansPage } from './pages/ChallansPage';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { LoginPage } from './pages/LoginPage';
import { PosPage } from './pages/PosPage';
import { ProductsPage } from './pages/ProductsPage';
import { PurchasesPage } from './pages/PurchasesPage';
import { ReceiptsPage } from './pages/ReceiptsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SalesPage } from './pages/SalesPage';
import { SettingsPage } from './pages/SettingsPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { TallyPage } from './pages/TallyPage';
import type { AppRoute } from './types/erp';

class ErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; message: string }> {
  state = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled UI Error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-[14px] border border-[#E5EAF1] bg-white p-8 text-center">
            <h1 className="text-[18px] font-semibold text-[#111827]">Something went wrong</h1>
            <p className="text-[13px] text-[#64748B] mt-2 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 px-4 py-2 text-[13px] font-medium text-white bg-[#172554] rounded-[9px]"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function ErpWorkspace() {
  const { authReady, firebaseUser, isActiveStaff, isSuperAdmin } = useAuth();
  const [route, setRoute] = useState<AppRoute>('dashboard');

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8FC] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 rounded-[11px] bg-[#172554] text-white flex items-center justify-center font-semibold text-[16px]">
            V
          </div>
          <p className="text-[13px] text-[#64748B]">Loading Vantara ERP...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !isActiveStaff) {
    return <LoginPage />;
  }

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage onNavigate={setRoute} />;
      case 'sales':
        return <SalesPage mode="list" onNavigate={setRoute} />;
      case 'sales-create':
        return <SalesPage mode="create" onNavigate={setRoute} />;
      case 'sales-register':
        return <SalesPage mode="register" onNavigate={setRoute} />;
      case 'purchases':
        return <PurchasesPage mode="list" onNavigate={setRoute} />;
      case 'purchases-create':
        return <PurchasesPage mode="create" onNavigate={setRoute} />;
      case 'purchases-register':
        return <PurchasesPage mode="register" onNavigate={setRoute} />;
      case 'receipts':
      case 'receipts-register':
        return <ReceiptsPage mode="register" onNavigate={setRoute} />;
      case 'receipts-create':
        return <ReceiptsPage mode="create" onNavigate={setRoute} />;
      case 'challans':
      case 'challans-register':
        return <ChallansPage mode="register" onNavigate={setRoute} />;
      case 'challans-create':
        return <ChallansPage mode="create" onNavigate={setRoute} />;
      case 'customers':
        return <CustomersPage />;
      case 'suppliers':
        return <SuppliersPage />;
      case 'products':
        return <ProductsPage />;
      case 'approvals':
        return isSuperAdmin ? <ApprovalsPage /> : <DashboardPage onNavigate={setRoute} />;
      case 'reports':
        return <ReportsPage />;
      case 'tally':
        return isSuperAdmin ? <TallyPage /> : <DashboardPage onNavigate={setRoute} />;
      case 'pos':
        return <PosPage />;
      case 'employees':
        return isSuperAdmin ? <EmployeesPage /> : <DashboardPage onNavigate={setRoute} />;
      case 'audit-logs':
        return isSuperAdmin ? <AuditLogsPage /> : <DashboardPage onNavigate={setRoute} />;
      case 'settings':
        return isSuperAdmin ? <SettingsPage /> : <DashboardPage onNavigate={setRoute} />;
      default:
        return <DashboardPage onNavigate={setRoute} />;
    }
  };

  return (
    <ErpDataProvider>
      <AppShell route={route} onNavigate={setRoute}>
        {renderPage()}
      </AppShell>
    </ErpDataProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <ErpWorkspace />
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
