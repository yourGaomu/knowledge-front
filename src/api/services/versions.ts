import { http } from '../http';
import { kbBase, seg } from '../paths';
import type { Attempt, Chunk, IrPage, Page, PdfPreview, VersionSummary } from '../types';

export interface VersionChunkParams {
  cursor?: string;
  page_size?: number;
  q?: string;
  status?: 'enabled' | 'disabled';
  edited?: boolean;
}

export const versionsApi = {
  get: (spaceId: string, kbId: string, versionId: string) =>
    http.get<VersionSummary>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}`),

  attempts: (spaceId: string, kbId: string, versionId: string) =>
    http.get<Attempt[]>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/attempts`),

  retry: (spaceId: string, kbId: string, versionId: string) =>
    http.post<VersionSummary>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/retry`),

  cancel: (spaceId: string, kbId: string, versionId: string) =>
    http.post<VersionSummary>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/cancel`),

  retryGraph: (spaceId: string, kbId: string, versionId: string) =>
    http.post<VersionSummary>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/graph/retry`),

  chunks: (spaceId: string, kbId: string, versionId: string, params?: VersionChunkParams) =>
    http.get<Page<Chunk>>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/chunks`, {
      query: params ? { ...params } : undefined,
    }),

  ir: (spaceId: string, kbId: string, versionId: string, from = 0, limit = 200) =>
    http.get<IrPage>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/ir`, {
      query: { from, limit },
    }),

  pdfPreview: (spaceId: string, kbId: string, versionId: string, signal?: AbortSignal) =>
    http.get<PdfPreview>(`${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/preview/pdf`, {
      signal,
      timeoutMs: 40_000,
    }),

  previewPageUrl: (spaceId: string, kbId: string, versionId: string, page: number) =>
    `${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/preview/pdf/pages/${page}`,

  originalUrl: (
    spaceId: string,
    kbId: string,
    versionId: string,
    disposition: 'inline' | 'attachment' = 'attachment',
  ) => `${kbBase(spaceId, kbId)}/versions/${seg(versionId)}/original?disposition=${disposition}`,
};
