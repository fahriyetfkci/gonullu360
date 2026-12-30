import UserManagementPanel from './UserManagementPanel';
import BillingPanel from '../organization-services/BillingPanel';
import SupportPanel from '../organization-services/SupportPanel';

// Add future panels here. Each panel can also check organization membership
// through isVisible(user); authorization for real mutations belongs on the API.
export const settingsPanels = [
  { id: 'user-management', isVisible: user => user?.role === 'ADMIN', Component: UserManagementPanel },
  { id: 'billing', isVisible: user => user?.role === 'ADMIN', Component: BillingPanel },
  { id: 'gonullu360-support', isVisible: user => user?.role === 'ADMIN', Component: SupportPanel },
];

export function getSettingsPanels(user) {
  return settingsPanels.filter(panel => panel.isVisible(user));
}
