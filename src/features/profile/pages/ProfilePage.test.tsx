import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntdApp } from 'antd';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/api';
import type { ApiToken, ApiTokenSecret } from '@/api/types';
import ProfilePage from './ProfilePage';

const token: ApiToken = {
  id: 'token-1',
  name: '部署脚本',
  prefix: 'mkat_ab12cd34',
  created_at: '2026-12-05T00:00:00Z',
  expires_at: '2027-03-05T00:00:00Z',
  last_used_at: null,
  status: 'active',
};

const created: ApiTokenSecret = {
  token,
  secret: 'mkat_ab12cd34synthetic_secret',
};

function renderProfile() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return render(
    <MemoryRouter initialEntries={['/me?tab=tokens']}>
      <QueryClientProvider client={client}>
        <AntdApp>
          <ProfilePage />
        </AntdApp>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe('ProfilePage 管理 API Token', () => {
  afterEach(() => vi.restoreAllMocks());

  it('撤销本人 Token 后刷新列表', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.authApi, 'listApiTokens').mockResolvedValue([token]);
    const revoke = vi.spyOn(api.authApi, 'revokeApiToken').mockResolvedValue(undefined);

    renderProfile();
    expect(await screen.findByText('部署脚本')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '撤销' }));
    await user.click(screen.getByRole('button', { name: '确认撤销' }));
    await waitFor(() => expect(revoke).toHaveBeenCalledWith(token.id));
  });

  it('创建 Token 后在一次性弹窗显示 Bearer 密钥', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.authApi, 'listApiTokens').mockResolvedValue([token]);
    const create = vi.spyOn(api.authApi, 'createApiToken').mockResolvedValue(created);
    renderProfile();

    expect(await screen.findByText('部署脚本')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '创建 API Token' }));
    await user.type(screen.getByPlaceholderText('例如：生产环境自动同步脚本'), '备份任务');
    await user.click(screen.getByRole('button', { name: '创建并显示密钥' }));

    expect(await screen.findByText(created.secret)).toBeInTheDocument();
    expect(create).toHaveBeenCalledWith({ name: '备份任务', expires_in_days: 90 });
  }, 15_000);
});
