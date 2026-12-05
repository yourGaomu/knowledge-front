import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { api } from '@/api';
import { PreviewDrawer } from './PreviewDrawer';

vi.mock('@/hooks/useCapabilities', () => ({
  useCapabilities: () => ({ data: { features: { pdf_preview: true } } }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

it('uses the actual PDF page count and lets a viewer switch to IR if a page fails', async () => {
  vi.spyOn(api.versionsApi, 'pdfPreview').mockResolvedValue({
    version_id: 'version',
    page_count: 2,
  });
  const ir = vi.spyOn(api.versionsApi, 'ir').mockResolvedValue({
    version_id: 'version',
    format: 'pdf',
    location_precision: 'page',
    blocks: [{ ordinal: 1, type: 'paragraph', text: '结构化文本样例' }],
    next_from: null,
  });
  const client = new QueryClient();
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <PreviewDrawer
        open
        spaceId="space"
        kbId="kb"
        versionId="version"
        documentTitle="PDF 样例"
        format="pdf"
        canDownload={false}
        onClose={() => {}}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findByRole('img', { name: '第 1 页预览' })).toBeVisible();
  expect(screen.getByRole('button', { name: /下载原件/ })).toBeDisabled();
  expect(ir).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: '下一页' }));
  const last = await screen.findByRole('img', { name: '第 2 页预览' });
  expect(last).toHaveAttribute(
    'src',
    '/api/v1/spaces/space/knowledge-bases/kb/versions/version/preview/pdf/pages/2',
  );
  expect(screen.getByRole('button', { name: '下一页' })).toBeDisabled();

  fireEvent.error(last);
  await user.click(screen.getByRole('button', { name: /切换为结构化解析视图/ }));
  expect(await screen.findByText('结构化文本样例')).toBeVisible();
});
