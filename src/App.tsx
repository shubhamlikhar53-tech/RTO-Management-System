import { useCallback, useEffect, useState } from 'react';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from './api/client.ts';
import type { AdminUser, NavSection } from './types.ts';
import { AuthScreen } from './components/AuthScreen.tsx';
import { Layout } from './components/Layout.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { ApplicantsView } from './components/ApplicantsView.tsx';
import { LearnerLicenceView } from './components/LearnerLicenceView.tsx';
import { DrivingLicenceView } from './components/DrivingLicenceView.tsx';
import { VehiclesView } from './components/VehiclesView.tsx';
import { InsuranceView } from './components/InsuranceView.tsx';
import { PucView } from './components/PucView.tsx';
import { FinesView } from './components/FinesView.tsx';
import { PaymentsView } from './components/PaymentsView.tsx';
import { QrSystemView } from './components/QrSystemView.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { AdministrationView } from './components/AdministrationView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { ToastContainer, type ToastMessage } from './components/ui/Toast.tsx';

export default function App() {
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: 'success' | 'error', text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setAdmin(null);
      setUnreadCount(0);
      setActiveSection('dashboard');
      pushToast('error', 'Session expired or server restarted. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, [pushToast]);

  const refreshUnreadCount = useCallback(async () => {
    try {
      const res = await apiRequest<{ kpis: { unreadNotifications: number } }>('/api/dashboard/stats');
      setUnreadCount(res.kpis.unreadNotifications);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (admin) {
      refreshUnreadCount();
    }
  }, [admin, refreshUnreadCount]);

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setAuthToken(null);
      setAdmin(null);
      setActiveSection('dashboard');
    }
  };

  if (!admin) {
    return (
      <>
        <AuthScreen onAuthenticated={(a) => setAdmin(a)} />
        <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
      </>
    );
  }

  return (
    <>
      <Layout
        admin={admin}
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onLogout={handleLogout}
        unreadCount={unreadCount}
        onRefreshNotifications={refreshUnreadCount}
      >
        {activeSection === 'dashboard' && (
          <DashboardView onNavigate={setActiveSection} onSyncUnread={setUnreadCount} />
        )}
        {activeSection === 'applicants' && <ApplicantsView onToast={pushToast} />}
        {activeSection === 'learner-licence' && <LearnerLicenceView onToast={pushToast} />}
        {activeSection === 'driving-licence' && <DrivingLicenceView onToast={pushToast} />}
        {activeSection === 'vehicles' && <VehiclesView onToast={pushToast} />}
        {activeSection === 'insurance' && <InsuranceView onToast={pushToast} />}
        {activeSection === 'puc' && <PucView onToast={pushToast} />}
        {activeSection === 'fines' && <FinesView onToast={pushToast} />}
        {activeSection === 'payments' && <PaymentsView onToast={pushToast} />}
        {activeSection === 'qr-system' && <QrSystemView onToast={pushToast} />}
        {activeSection === 'reports' && <ReportsView onToast={pushToast} />}
        {activeSection === 'administration' && (
          <AdministrationView
            currentAdmin={admin}
            onAdminUpdated={(updated) => setAdmin((prev) => (prev ? { ...prev, ...updated } : updated))}
            onToast={pushToast}
          />
        )}
        {activeSection === 'settings' && <SettingsView admin={admin} onToast={pushToast} />}
      </Layout>
      <ToastContainer toasts={toasts} onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))} />
    </>
  );
}
