import React, { useEffect, useState } from 'react';

import ApplicationDetailPage from './pages/ApplicationDetailPage';
import PublicFormPage from './features/form-builder/PublicFormPage';
import AccountActionPage from './features/auth/AccountActionPage';
import DataEntryPage from './pages/DataEntryPage';
import NotificationsPage from './pages/NotificationsPage';
import SettingsPage from './features/settings/SettingsPage';
import ProfileEditPage from './features/settings/ProfileEditPage';
import NotificationSettingsPage from './features/settings/NotificationSettingsPage';
import Dashboard from './pages/Dashboard';
import VolunteerListPage from './pages/VolunteerListPage';
import ProfilePage from './pages/ProfilePage';
import FormBuilderFeature from './features/form-builder/FormBuilderFeature';
import EventManagementFeature from './features/event-management/EventManagementFeature';
import ReportsPage from './features/coordinator/ReportsPage';
import { VolunteerDirectoryPage, VolunteerSearchPage } from './features/coordinator/VolunteersPages';
import GroupsPage from './features/coordinator/GroupsPage';
import MapPage from './features/coordinator/MapPage';
import ApplicationsPage from './features/coordinator/ApplicationsPage';
import MessagesPage from './features/coordinator/MessagesPage';
import SecurityPage from './features/coordinator/SecurityPage';
import LoginPage from './features/auth/LoginPage';
import UserRolesPage from './pages/UserRolesPage';
import { useAuth } from './features/auth/AuthProvider';
import { canViewReports, isCoordinator, isStaff, usesWorkspace } from './features/auth/roles';
import CoordinatorApp from './features/coordinator-panel/CoordinatorApp';

const coordinatorPages = {
  '#reports': ReportsPage, '#volunteer-search': VolunteerSearchPage, '#groups': GroupsPage, '#map': MapPage,
  '#applications': ApplicationsPage, '#messages': MessagesPage, '#security': SecurityPage,
};

function App() {
  const { status, user } = useAuth();
  const getCurrentPage = () => {
    const hash = window.location.hash;
    if (hash === '#settings/profile-edit') return 'profile-edit';
    if (hash === '#settings/notifications') return 'notification-settings';
    if (hash === '#settings') return 'settings';
    if (hash.startsWith('#form/')) return 'public-form';

    if (hash === '#volunteers') {
      return 'volunteers';
    }

    if (hash === '#profile' || hash.startsWith('#profile/')) {
      return 'profile';
    }

    if (hash === '#forms' || hash.startsWith('#forms/')) {
      return 'forms';
    }

    if (hash === '#events') {
      return 'events';
    }

    if (coordinatorPages[hash]) return hash;
    if (hash.startsWith('#application/')) return 'application';
    if (hash === '#data-entry') return 'data-entry';
    if (hash === '#notifications') return 'notifications';
    if (hash === '#users-roles') return 'users-roles';
    if (hash === '#volunteer-map') return 'volunteer-map';
    return 'dashboard';
  };

  const [currentPage, setCurrentPage] = useState(getCurrentPage());
  const settingsPages = ['settings', 'profile-edit', 'notification-settings'];
  const needsSettingsRedirect = status === 'authenticated' && !isStaff(user?.role)
    && currentPage !== 'public-form' && !settingsPages.includes(currentPage);

  useEffect(() => {
    if (needsSettingsRedirect) window.location.hash = 'settings';
  }, [needsSettingsRedirect, currentPage]);

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentPage(getCurrentPage());
    };

    window.addEventListener('hashchange', handleHashChange);

    return () => {
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  if (['/reset-password', '/verify-email'].includes(window.location.pathname)) return <AccountActionPage />;
  if (currentPage === 'public-form') return <PublicFormPage key={window.location.hash} />;

  if (status === 'loading') {
    return <div className="auth-loading-screen">Oturum kontrol ediliyor...</div>;
  }

  if (status !== 'authenticated') {
    return <LoginPage />;
  }

  // Other roles currently have access to account settings only.
  if (needsSettingsRedirect) return <SettingsPage />;

  // Gönüllü Koordinatörü kendi panelini (STK paneli düzeni) kullanır; diğer roller aşağıdaki sayfaları görür.
  if (isCoordinator(user.role)) return <CoordinatorApp page={currentPage} />;

  if (currentPage === '#reports' && !canViewReports(user.role)) return <Dashboard />;
  const CoordinatorPage = coordinatorPages[currentPage];
  if (CoordinatorPage) return <CoordinatorPage />;
  if (currentPage === 'application') return <ApplicationDetailPage key={window.location.hash} />;
  if (currentPage === 'data-entry') return <DataEntryPage />;
  if (currentPage === 'notifications') return <NotificationsPage />;
  if (currentPage === 'users-roles') return <UserRolesPage />;
  if (currentPage === 'settings') return <SettingsPage />;
  if (currentPage === 'notification-settings') return <NotificationSettingsPage />;
  if (currentPage === 'profile-edit') return <ProfileEditPage />;

  if (currentPage === 'volunteers') {
    return usesWorkspace(user.role) ? <VolunteerDirectoryPage /> : <VolunteerListPage />;
  }

  if (currentPage === 'profile') {
    return <ProfilePage key={window.location.hash} />;
  }

  if (currentPage === 'forms') {
    return <FormBuilderFeature />;
  }

  if (currentPage === 'events') {
    return <EventManagementFeature />;
  }

  return <Dashboard />;
}

export default App;
