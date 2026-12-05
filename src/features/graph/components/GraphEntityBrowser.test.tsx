import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { GraphEntityBrowser } from './GraphEntityBrowser';

afterEach(() => vi.restoreAllMocks());

it('displays evidence-verified entity aliases and filters by alias', async () => {
  const entityNames = vi.spyOn(api.graphApi, 'entityNames').mockResolvedValue({
    items: [
      {
        id: 'entity-1',
        name: '财务部',
        aliases: ['Finance', '财务处'],
        aliases_truncated: true,
      },
    ],
    next_cursor: null,
  });
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <GraphEntityBrowser spaceId="space-1" kbId="kb-1" />
    </QueryClientProvider>,
  );

  expect(await screen.findByText('财务部')).toBeInTheDocument();
  expect(screen.getByText('Finance')).toBeInTheDocument();
  expect(screen.getByText('财务处')).toBeInTheDocument();
  expect(screen.getByText('别名较多，当前仅显示前 32 项')).toBeInTheDocument();

  await user.type(screen.getByLabelText('实体名称或别名'), 'finance');
  await user.click(screen.getByRole('button', { name: /筛\s*选/ }));
  expect(await screen.findByText('财务部')).toBeInTheDocument();
  expect(entityNames).toHaveBeenLastCalledWith('space-1', 'kb-1', {
    cursor: undefined,
    q: 'finance',
    page_size: 25,
  });
});
