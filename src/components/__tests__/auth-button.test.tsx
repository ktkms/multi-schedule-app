import { fireEvent, render, screen } from '@testing-library/react';
import { useSession, signIn } from 'next-auth/react';
import AuthButton from '../auth/auth-button';
import AccountActions from '../auth/account-actions';

jest.mock('next-auth/react', () => ({ useSession: jest.fn(), signIn: jest.fn() }));

test('未ログイン時のヘッダーはアカウントへ案内し、Google認証はアカウントで選択した時だけ始まる', () => {
  (useSession as jest.Mock).mockReturnValue({ data: null, status: 'unauthenticated' });
  render(
    <>
      <AuthButton />
      <AccountActions isAuthenticated={false} />
    </>,
  );
  expect(screen.getByRole('link', { name: 'ログイン' })).toHaveAttribute('href', '/account');
  expect(signIn).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Googleでログイン' }));
  expect(signIn).toHaveBeenCalledWith('google', { callbackUrl: window.location.href });
});
test('ログイン済みのアカウントアイコンは引き続きアカウントページへ移動する', () => {
  (useSession as jest.Mock).mockReturnValue({ data: { user: {} }, status: 'authenticated' });
  render(<AuthButton />);
  expect(screen.getByRole('link', { name: 'アカウントページへ' })).toHaveAttribute(
    'href',
    '/account',
  );
});
