import { fireEvent, render, screen, within } from '@testing-library/react';
import UserRolesPage from './UserRolesPage';

let mockUser = { name: 'Test Kullanıcı', email: 'test@example.com', role: 'PRESIDENT' };
jest.mock('../features/auth/AuthProvider', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../features/stk/StkLayout', () => ({ children }) => <div>{children}</div>);

beforeEach(() => {
  window.localStorage.clear();
  mockUser = { name: 'Test Kullanıcı', email: 'test@example.com', role: 'PRESIDENT' };
});

test('Genel Başkan edits users and sees every role in the permission matrix', () => {
  render(<UserRolesPage />);
  expect(screen.getByRole('button', { name: /Kullanıcı ekle/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('tab', { name: 'Rol ve yetki matrisi' }));
  const header = screen.getAllByRole('columnheader').map(cell => cell.textContent);
  expect(header).toContain('STK Genel Başkanı');
  expect(header).toContain('Gönüllü Koordinatörü');
});

test('coordinator sees only its own permissions and no upper management', () => {
  mockUser = { ...mockUser, role: 'COORDINATOR' };
  render(<UserRolesPage />);
  expect(screen.queryByRole('button', { name: /Kullanıcı ekle/ })).not.toBeInTheDocument();
  expect(screen.queryByRole('combobox', { name: /rolü/ })).not.toBeInTheDocument();
  const roleFilter = screen.getByLabelText('Rol filtresi');
  expect(within(roleFilter).queryByRole('option', { name: 'STK Genel Başkanı' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: 'Yetkilerim' }));
  const header = screen.getAllByRole('columnheader').map(cell => cell.textContent);
  expect(header).toEqual(['Modül', 'Erişim düzeyi']);
  expect(screen.queryByText('STK Genel Başkanı')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Varsayılana dön' })).not.toBeInTheDocument();
  const row = screen.getByRole('row', { name: /Güvenlik ve Yedekleme/ });
  expect(within(row).getByText('Yok')).toBeInTheDocument();
});

test('coordinator can manage users when its own permission allows editing', () => {
  mockUser = { ...mockUser, role: 'COORDINATOR' };
  window.localStorage.setItem('gonullu360.stk.permissions', JSON.stringify({ 'users-roles': { coordinator: 'edit' } }));
  render(<UserRolesPage />);
  expect(screen.getByRole('button', { name: /Kullanıcı ekle/ })).toBeInTheDocument();
});
