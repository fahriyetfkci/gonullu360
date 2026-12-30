import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import PlatformShell from './PlatformShell';
import { getTickets } from './platformApi';

// Süper admin panelinin sayfa yönlendirmesi (App.jsx ile aynı hash yöntemi).
const PlatformOverviewPage = lazy(() => import('./PlatformOverviewPage'));
const OrganizationsPage = lazy(() => import('./OrganizationsPage'));
const SupportAccountsPage = lazy(() => import('./SupportAccountsPage'));
const PlansPage = lazy(() => import('./PlansPage'));
const AllUsersPage = lazy(() => import('./AllUsersPage'));
const SupportTicketsPage = lazy(() => import('./SupportTicketsPage'));
const PlatformSettingsPage = lazy(() => import('./PlatformSettingsPage'));

const PAGES = {
  platform: PlatformOverviewPage,
  orgs: OrganizationsPage,
  plans: PlansPage,
  allusers: AllUsersPage,
  tickets: SupportTicketsPage,
  settings: PlatformSettingsPage,
};

// #orgs/<STK>/support: destek modu için hesap listesi
const supportOrganizationFromHash = () => /^#orgs\/([\w-]+)\/support$/.exec(window.location.hash)?.[1] || '';

const currentPageFromHash = () => {
  const hash = window.location.hash.replace('#', '');
  if (hash.startsWith('settings')) return 'settings';
  if (supportOrganizationFromHash()) return 'orgs';
  return PAGES[hash] ? hash : 'platform';
};

export default function PlatformRoutes() {
  const [page, setPage] = useState(currentPageFromHash);
  const [supportOrganization, setSupportOrganization] = useState(supportOrganizationFromHash);
  const [openTickets, setOpenTickets] = useState(0);

  useEffect(() => {
    const onHashChange = () => { setPage(currentPageFromHash()); setSupportOrganization(supportOrganizationFromHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Menüdeki "Destek Talepleri" rozeti için açık talep sayısı.
  const refreshBadges = useCallback(() => {
    getTickets('OPEN').then(result => setOpenTickets(result?.counts?.OPEN || 0)).catch(() => {});
  }, []);
  useEffect(() => { refreshBadges(); }, [refreshBadges, page]);

  const Page = PAGES[page];
  return (
    <PlatformShell currentPage={page} badges={{ openTickets }}>
      <Suspense fallback={<div className="g360-empty">Yükleniyor…</div>}>
        {supportOrganization ? <SupportAccountsPage organizationId={supportOrganization} /> : <Page onChanged={refreshBadges} />}
      </Suspense>
    </PlatformShell>
  );
}
