import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ReportsPage from './ReportsPage';

const report = {
  startDate: '2026-01-01T00:00:00.000Z', endDate: '2026-12-17T00:00:00.000Z',
  totals: { volunteers: 3, active: 2, newVolunteers: 1, completedEvents: 1, participations: 2, hours: 6 },
  monthly: [], cities: [{ city: 'İstanbul', total: 3, active: 2, participations: 2 }], genders: [], educations: [],
  events: [{ id: 'e1', name: 'Fidan Dikimi', startsAt: '2026-11-01T07:00:00.000Z', status: 'COMPLETED', capacity: 10, participants: 2, hours: 6 }],
  topVolunteers: [{ id: 7, name: 'Ayşe Kaya', city: 'İstanbul', events: 1, hours: 3 }],
  atRisk: { total: 13, days: 120, volunteers: [{ id: 9, name: 'Mehmet Can', city: 'İzmir', lastParticipation: null }] },
};

jest.mock('../../services/client', () => {
  const client = { get: async () => ({ data: { data: report } }) };
  return { apiClient: client, createApiClient: () => client };
});

jest.mock('../auth/AuthProvider', () => ({
  useAuth: () => ({ status: 'authenticated', user: { id: 'u1', email: 'baskan@example.com', role: 'PRESIDENT' }, logout: jest.fn() }),
}));

test('gönüllü takibi sekmesi en aktif gönüllüleri ve kopma riskini gösterir', async () => {
  render(<ReportsPage />);
  await screen.findByText('Toplam gönüllü');
  userEvent.click(screen.getByRole('button', { name: 'Gönüllü takibi' }));

  const top = screen.getByRole('heading', { name: 'En aktif gönüllüler' }).closest('section');
  expect(within(top).getByRole('link', { name: 'Ayşe Kaya' })).toHaveAttribute('href', '#profile/7');

  const risk = screen.getByRole('heading', { name: 'Kopma riski' }).closest('section');
  expect(within(risk).getByText('Hiç katılmadı')).toBeInTheDocument();
  expect(within(risk).getByText(/ve 12 gönüllü daha/)).toBeInTheDocument();
});

test('etkinlik sekmesi tamamlanan etkinliğin gönüllülük saatini gösterir', async () => {
  render(<ReportsPage />);
  await screen.findByText('Toplam gönüllü');
  userEvent.click(screen.getByRole('button', { name: 'Etkinlik' }));
  const row = screen.getByText('Fidan Dikimi').closest('tr');
  expect(within(row).getAllByRole('cell').at(-1)).toHaveTextContent('6');
});
