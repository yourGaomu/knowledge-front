import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Me } from '@/api/types';
import {
  RequireAuth,
  RequirePermission,
  RequirePlatformAdmin,
  RequireSpace,
} from '@/app/guards';
import { useSessionStore } from '@/stores/session';

const VIEWER_SESSION: Me = {
  user: {
    id: 'user-viewer',
    email: 'viewer@example.com',
    display_name: 'Viewer',
    status: 'active',
    platform_role: 'none',
    created_at: '2026-01-01T00:00:00Z',
  },
  memberships: [
    {
      space: { id: 'space-rd', name: '研发中心', status: 'active' },
      role: 'viewer',
      permissions: ['space.view', 'kb.view', 'doc.view'],
    },
  ],
};

function renderWithRoutes(initialPath: string) {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<div>Login Page</div>} />
        <Route path="/403" element={<div>403 Redirect</div>} />
        <Route element={<RequireAuth />}>
          <Route
            path="/admin"
            element={
              <RequirePlatformAdmin>
                <div>Admin Content</div>
              </RequirePlatformAdmin>
            }
          />
          <Route path="/s/:spaceId" element={<RequireSpace />}>
            <Route path="kb" element={<div>Space KB List</div>} />
            <Route
              path="withdraw"
              element={
                <RequirePermission perm="doc.withdraw">
                  <div>Withdraw Secret</div>
                </RequirePermission>
              }
            />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('Route guards', () => {
  it('redirects unauthenticated users to /login', () => {
    useSessionStore.setState({ hydrated: true, user: null, memberships: [] });
    renderWithRoutes('/s/space-rd/kb');
    expect(screen.getByText('Login Page')).toBeInTheDocument();
  });

  it('allows space members into authorized spaces and blocks unauthorized spaces or actions', () => {
    useSessionStore.getState().setSession(VIEWER_SESSION);

    const { unmount } = renderWithRoutes('/s/space-rd/kb');
    expect(screen.getByText('Space KB List')).toBeInTheDocument();
    unmount();

    const { unmount: unmountOther } = renderWithRoutes('/s/space-other/kb');
    expect(screen.getByText('403 Redirect')).toBeInTheDocument();
    unmountOther();

    const { unmount: unmountAdmin } = renderWithRoutes('/admin');
    expect(screen.getByText('403 Redirect')).toBeInTheDocument();
    unmountAdmin();

    renderWithRoutes('/s/space-rd/withdraw');
    expect(screen.getByText('您没有访问该空间或执行此操作的权限。')).toBeInTheDocument();
  });
});
