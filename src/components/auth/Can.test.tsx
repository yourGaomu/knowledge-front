import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { qk } from '@/api';
import type { Capabilities, Me } from '@/api/types';
import { Can } from '@/components/auth/Can';
import { useSessionStore } from '@/stores/session';

const TEST_CAPABILITIES: Capabilities = {
  upload: {
    max_file_bytes: 67_108_864,
    allowed_extensions: ['.pdf', '.md', '.txt'],
    max_files_per_batch: 20,
    max_concurrent_uploads: 3,
  },
  text_import: { max_chars: 200_000 },
  url_import: { enabled: true, max_bytes: 67_108_864 },
  metadata: {
    max_fields_per_kb: 20,
    max_attrs_per_doc: 20,
    max_value_length: 256,
    max_tags_per_doc: 20,
  },
  invitation: { expires_in_hours: 72 },
  password_policy: { min_length: 8, require_classes: 2 },
  features: {
    auth: true,
    spaces: true,
    members: true,
    kb_crud: true,
    upload: true,
    text_import: true,
    url_import: true,
    versions: true,
    reparse: true,
    withdraw: true,
    restore: true,
    retry: true,
    cancel: true,
    chunk_edit: true,
    chunk_toggle: true,
    ir_preview: true,
    pdf_preview: true,
    batches: true,
    metadata_schema: false,
    search: true,
    rerank: false,
    embedding_rebuild: false,
    graph_projection: false,
    graph_query: false,
    graph_browse: false,
    graph: false,
    mcp_tokens: false,
    byok: false,
    audit: false,
    platform_admin: true,
    password_reset: false,
    invite_email: false,
  },
  mcp: {
    tools: [],
    endpoint_url: 'https://knowledge.example.internal/mcp',
    max_rate_limit_per_minute: 60,
    max_response_tokens: 8000,
  },
};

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

function renderCan(spaceId: string) {
  const qc = new QueryClient();
  qc.setQueryData(qk.capabilities, TEST_CAPABILITIES);
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[`/s/${spaceId}/documents`]}>
        <Routes>
          <Route
            path="/s/:spaceId/documents"
            element={
              <div>
                <Can perm="doc.view" feature="upload">
                  <span>上传可用</span>
                </Can>
                <Can perm="doc.view" feature="graph" fallback={<span>图谱未开放</span>}>
                  <span>图谱可用</span>
                </Can>
                <Can perm="doc.withdraw" fallback={<span>无撤回权</span>}>
                  <span>撤回</span>
                </Can>
              </div>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Can component', () => {
  it('renders children when user holds permission and feature flag is enabled', () => {
    useSessionStore.getState().setSession(VIEWER_SESSION);

    renderCan('space-rd');

    expect(screen.getByText('上传可用')).toBeInTheDocument();
    expect(screen.getByText('图谱未开放')).toBeInTheDocument();
    expect(screen.queryByText('图谱可用')).not.toBeInTheDocument();
    expect(screen.getByText('无撤回权')).toBeInTheDocument();
    expect(screen.queryByText('撤回')).not.toBeInTheDocument();
  });
});
