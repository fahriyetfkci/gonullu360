import React, { lazy, Suspense, useEffect, useState } from "react";
import { useAuth } from './features/auth/AuthProvider';
import { usePlatformAccess } from './features/platform/usePlatformAccess';
import { useSupportSession } from './features/platform/supportMode';
import SupportBanner from './features/platform/SupportBanner';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const VolunteerListPage = lazy(() => import('./pages/VolunteerListPage'));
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
const PlatformRoutes = lazy(() => import('./features/platform/PlatformRoutes'));

const PageLoading = () => <div style={{minHeight:'100vh',display:'grid',placeItems:'center',color:'#7f8b92'}}>Yükleniyor…</div>;

function App() {
  const getCurrentPage = () => {
    const pageFromHash = window.location.hash.replace("#", "");

    if (pageFromHash === "volunteers" || pageFromHash === "volunteers/map") {
      return "volunteers";
    }

    if (pageFromHash.startsWith("profile")) {
      return "profile";
    }

    if (pageFromHash.startsWith("application")) {
      return "application";
    }

    if (pageFromHash === "forms") {
      return "forms";
    }

    if (pageFromHash === "security") {
      return "security";
    }

    if (pageFromHash === "events") return "event-overview";
    if (pageFromHash === "events/new") return "event-management";
    if (/^events\/\d+$/.test(pageFromHash)) return "event-detail";

    if (pageFromHash === "data-entry") {
      return "data-entry";
    }

    if (pageFromHash === "data-entry/records") return "data-entry-records";
    if (pageFromHash === "applications") return "applications";
    if (pageFromHash === "notifications") return "notifications";
    if (pageFromHash === "users") return "users";

    if (pageFromHash === "settings/profile-edit") return "settings-profile-edit";
    if (pageFromHash === "settings/notifications") return "settings-notifications";
    if (pageFromHash === "settings") return "settings";

    return "dashboard";
  };

  const [currentPage, setCurrentPage] = useState(getCurrentPage());
  const [routeHash, setRouteHash] = useState(window.location.hash);
  const { status } = useAuth();
  // Platform yöneticisi (süper admin) ise STK paneli yerine platform paneli açılır.
  const platformAccess = usePlatformAccess(status === 'authenticated');
  // Destek modu: süper admin bir STK panelini o STK'nın yöneticisi olarak görüntüler.
  const supportSession = useSupportSession(status === 'authenticated' ? platformAccess : 'loading');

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

  if (status === 'loading') return <PageLoading />;
  if (status !== 'authenticated') return <Suspense fallback={<PageLoading />}><LoginPage /></Suspense>;
  if (platformAccess === 'loading') return <PageLoading />;
  if (platformAccess === true && !supportSession) return <Suspense fallback={<PageLoading />}><PlatformRoutes /></Suspense>;

  let page;

  if (currentPage === "volunteers") {
    // Menüden Liste/Harita arasında geçişte sayfanın doğru sekmeyle açılması için yeniden oluşturulur.
    page = <VolunteerListPage key={routeHash === "#volunteers/map" ? "map" : "list"} />;
  }

  if (currentPage === "profile") {
    page = <ProfilePage />;
  }

  if (currentPage === "application") {
    page = <ApplicationDetailPage />;
  }

  if (currentPage === "forms") {
    page = <FormBuilderFeature />;
  }

  if (currentPage === "security") {
    page = <SecurityPage />;
  }

  if (currentPage === "event-management") {
    page = <EventManagementPage />;
  }

  if (currentPage === "event-overview") {
    page = <EventOverviewPage />;
  }

  if (currentPage === "event-detail") {
    page = <EventDetailPage />;
  }

  if (currentPage === "data-entry") page = <DataEntryPage />;
  if (currentPage === "settings") page = <SettingsPage />;
  if (currentPage === "settings-profile-edit") page = <ProfileEditPage />;
  if (currentPage === "settings-notifications") page = <NotificationSettingsPage />;
  if (currentPage === "data-entry-records") page = <DataRecordsPage />;
  if (currentPage === "applications") page = <ApplicationsPage />;
  if (currentPage === "notifications") page = <CommunicationPage />;
  if (currentPage === "users") page = <UsersPage />;

  page ??= <Dashboard />;
  if (supportSession) return <><Suspense fallback={<PageLoading />}>{page}</Suspense><SupportBanner session={supportSession} /></>;
  return <Suspense fallback={<PageLoading />}>{page}</Suspense>;
}

export default App;
