import React, { lazy, Suspense, useEffect, useState } from "react";
import { useAuth } from './features/auth/AuthProvider';
import { normalizedPanelRole } from './components/Sidebar';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const ProvinceDashboard = lazy(() => import('./pages/ProvinceDashboard'));
const VolunteerListPage = lazy(() => import('./pages/VolunteerListPage'));
const VolunteerSearchPage = lazy(() => import('./pages/VolunteerSearchPage'));
const VolunteerGroupsPage = lazy(() => import('./pages/VolunteerGroupsPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const ApplicationDetailPage = lazy(() => import('./pages/ApplicationDetailPage'));
const FormBuilderFeature = lazy(() => import('./features/form-builder/FormBuilderFeature'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const SecurityPage = lazy(() => import('./pages/SecurityPage'));
const EventDetailPage = lazy(() => import('./pages/EventDetailPage'));
const EventOverviewPage = lazy(() => import('./pages/EventOverviewPage'));
const EventManagementPage = lazy(() => import('./features/event-management/EventManagementFeature'));
const DataEntryPage = lazy(() => import('./pages/DataEntryPage'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'));
const ProfileEditPage = lazy(() => import('./features/settings/ProfileEditPage'));
const NotificationSettingsPage = lazy(() => import('./features/settings/NotificationSettingsPage'));
const DataRecordsPage = lazy(() => import('./pages/DataRecordsPage'));
const ApplicationsPage = lazy(() => import('./pages/ApplicationsPage'));
const CommunicationPage = lazy(() => import('./pages/CommunicationPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));

const PageLoading = () => <div style={{minHeight:'100vh',display:'grid',placeItems:'center',color:'var(--g360-text-muted)'}}>Yükleniyor…</div>;

export const isProvinceManagerRole = (role) => normalizedPanelRole(role) === 'IL_SORUMLUSU';

// Menüde görünmeyen sayfalar hash değiştirilerek de açılamaz.
const PROVINCE_MANAGER_ROUTES = new Set([
  'dashboard',
  'volunteers',
  'volunteer-search',
  'volunteer-groups',
  'profile',
  'applications',
  'application',
  'event-overview',
  'event-management',
  'event-detail',
  'security',
  'settings',
  'settings-profile-edit',
  'settings-notifications',
  'data-entry',
  'data-entry-records',
]);
const VOLUNTEER_ROUTES = new Set([
  'dashboard',
  'volunteers',
  'profile',
  'event-overview',
  'event-detail',
]);

export const canAccessPage = (role, page) => {
  const normalized = normalizedPanelRole(role);
  if (normalized === 'ADMIN') return true;
  if (normalized === 'IL_SORUMLUSU') return PROVINCE_MANAGER_ROUTES.has(page);
  if (normalized === 'VOLUNTEER') return VOLUNTEER_ROUTES.has(page);
  return page === 'dashboard';
};

export function resolvePageFromHash(hash) {
  const pageFromHash = String(hash || "").replace(/^#/, "");

  if (pageFromHash === "volunteers" || pageFromHash === "volunteers/map") {
    return "volunteers";
  }

  if (pageFromHash === "volunteer-search") return "volunteer-search";
  if (pageFromHash === "volunteer-groups") return "volunteer-groups";

  if (pageFromHash.startsWith("profile")) {
    return "profile";
  }

  // "applications" (liste) ile "application/:id" (detay) ayrı sayfalardır.
  if (pageFromHash === "applications") return "applications";
  if (pageFromHash.startsWith("application/")) return "application";

  if (pageFromHash === "forms" || pageFromHash.startsWith("forms/")) {
    return "forms";
  }

  if (pageFromHash === "security") {
    return "security";
  }

  if (pageFromHash === "events") return "event-overview";
  if (pageFromHash === "events/new") return "event-management";
  if (/^events\/\d+\/edit$/.test(pageFromHash)) return "event-management";
  if (/^events\/\d+$/.test(pageFromHash)) return "event-detail";

  if (pageFromHash === "data-entry") {
    return "data-entry";
  }

  if (pageFromHash === "data-entry/records") return "data-entry-records";
  if (pageFromHash === "notifications") return "notifications";
  if (pageFromHash === "users") return "users";

  if (pageFromHash === "settings/profile-edit") return "settings-profile-edit";
  if (pageFromHash === "settings/notifications") return "settings-notifications";
  if (pageFromHash === "settings") return "settings";

  return "dashboard";
}

function App() {
  const getCurrentPage = () => resolvePageFromHash(window.location.hash);

  const [currentPage, setCurrentPage] = useState(getCurrentPage());
  const [routeHash, setRouteHash] = useState(window.location.hash);
  const { status, user } = useAuth();

  useEffect(() => {
    const handleHashChange = () => {
      setCurrentPage(getCurrentPage());
      setRouteHash(window.location.hash);
    };

    window.addEventListener("hashchange", handleHashChange);

    return () => {
      window.removeEventListener("hashchange", handleHashChange);
    };
  }, []);

  // Gönüllü Haritası ayrı bir menü sayfasıdır; liste ile aynı route adını paylaştığı için
  // hash üzerinden ayrıca kontrol edilir.
  const requestedPage = currentPage === 'volunteers' && routeHash === '#volunteers/map'
    ? 'volunteers-map'
    : currentPage;
  const hasPageAccess = status !== 'authenticated' || canAccessPage(user?.role, requestedPage);

  useEffect(() => {
    if (status === 'authenticated' && !canAccessPage(user?.role, requestedPage)) {
      window.location.hash = 'dashboard';
    }
  }, [status, user, requestedPage]);

  if (status === 'loading') return <PageLoading />;
  if (status !== 'authenticated') return <Suspense fallback={<PageLoading />}><LoginPage /></Suspense>;

  const pageKey = hasPageAccess ? currentPage : 'dashboard';
  let page;

  if (pageKey === "volunteers") {
    // Menüden Liste/Harita arasında geçişte sayfanın doğru sekmeyle açılması için yeniden oluşturulur.
    page = <VolunteerListPage key={routeHash === "#volunteers/map" ? "map" : "list"} />;
  }

  if (pageKey === "volunteer-search") {
    page = <VolunteerSearchPage />;
  }

  if (pageKey === "volunteer-groups") {
    page = <VolunteerGroupsPage />;
  }

  if (pageKey === "profile") {
    page = <ProfilePage />;
  }

  if (pageKey === "application") {
    page = <ApplicationDetailPage />;
  }

  if (pageKey === "forms") {
    page = <FormBuilderFeature />;
  }

  if (pageKey === "security") {
    page = <SecurityPage />;
  }

  if (pageKey === "event-management") {
    page = <EventManagementPage />;
  }

  if (pageKey === "event-overview") {
    page = <EventOverviewPage />;
  }

  if (pageKey === "event-detail") {
    page = <EventDetailPage />;
  }

  if (pageKey === "data-entry") page = <DataEntryPage />;
  if (pageKey === "settings") page = <SettingsPage />;
  if (pageKey === "settings-profile-edit") page = <ProfileEditPage />;
  if (pageKey === "settings-notifications") page = <NotificationSettingsPage />;
  if (pageKey === "data-entry-records") page = <DataRecordsPage />;
  if (pageKey === "applications") page = <ApplicationsPage />;
  if (pageKey === "notifications") page = <CommunicationPage />;
  if (pageKey === "users") page = <UsersPage />;

  page ??= isProvinceManagerRole(user?.role) ? <ProvinceDashboard /> : <Dashboard />;
  return <Suspense fallback={<PageLoading />}>{page}</Suspense>;
}

export default App;
