import StkLayout from '../stk/StkLayout';
import { StkEmbedContext } from '../stk/StkEmbed';
import Dashboard from '../../pages/Dashboard';
import ApplicationDetailPage from '../../pages/ApplicationDetailPage';
import DataEntryPage from '../../pages/DataEntryPage';
import NotificationsPage from '../../pages/NotificationsPage';
import ProfilePage from '../../pages/ProfilePage';
import StkVolunteerListPage from '../../pages/StkVolunteerListPage';
import VolunteerMapPage from '../../pages/VolunteerMapPage';
import UserRolesPage from '../../pages/UserRolesPage';
import SettingsPage from '../settings/SettingsPage';
import ProfileEditPage from '../settings/ProfileEditPage';
import NotificationSettingsPage from '../settings/NotificationSettingsPage';
import FormBuilderFeature from '../form-builder/FormBuilderFeature';
import CoordinatorEventManagement from '../coordinator-events/EventManagementFeature';

// Kendi menüsü olan sayfayı StkLayout içine alır; sayfanın eski menüsü (Sidebar, Navbar) gizlenir.
function Embedded({ activePage, title, children }) {
  return (
    <StkLayout activePage={activePage} title={title}>
      <StkEmbedContext.Provider value><div className="stk-embedded">{children}</div></StkEmbedContext.Provider>
    </StkLayout>
  );
}

// Gönüllü Koordinatörü paneli. Menü (StkLayout): Anasayfa; Gönüllü Listesi, Gönüllü Haritası;
// Etkinlik Yönetimi, Form Yönetimi, Veri Girişi; Bildirim ve İletişim; Kullanıcılar ve Yetkiler, Ayarlar.
// Menüde olmayan sayfalar (ör. Güvenlik ve Yedekleme) anasayfaya döner.
export default function CoordinatorApp({ page }) {
  const hash = window.location.hash;
  switch (page) {
    case 'volunteers': return <StkVolunteerListPage />;
    case 'volunteer-map': return <VolunteerMapPage />;
    case 'events': return <CoordinatorEventManagement />;
    case 'users-roles': return <UserRolesPage />;
    case 'forms': return <Embedded activePage="forms" title="Form Yönetimi"><FormBuilderFeature /></Embedded>;
    case 'data-entry': return <Embedded activePage="data-entry" title="Veri Girişi"><DataEntryPage /></Embedded>;
    case 'notifications': return <Embedded activePage="notifications" title="Bildirim ve İletişim"><NotificationsPage /></Embedded>;
    case 'settings': return <Embedded activePage="settings" title="Ayarlar"><SettingsPage /></Embedded>;
    case 'notification-settings': return <Embedded activePage="settings" title="Ayarlar"><NotificationSettingsPage /></Embedded>;
    case 'profile-edit': return <Embedded activePage="settings" title="Ayarlar"><ProfileEditPage /></Embedded>;
    case 'profile': return <Embedded activePage="volunteers" title="Gönüllü Profili"><ProfilePage key={hash} /></Embedded>;
    case 'application': return <Embedded activePage="volunteers" title="Başvuru Detayı"><ApplicationDetailPage key={hash} /></Embedded>;
    default: return <Embedded activePage="dashboard" title="Anasayfa"><Dashboard /></Embedded>;
  }
}
