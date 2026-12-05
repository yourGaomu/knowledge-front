import { http } from '../http';
import { kbBase, seg } from '../paths';
import type {
  CursorParams,
  Entity,
  EntityDetail,
  GraphStats,
  GraphQueryResult,
  GraphEvidencePage,
  GraphEntitySummary,
  GraphStatusSummary,
  KbGraphSettings,
  KbGraphSettingsUpdate,
  Page,
  Relation,
  RelationDetail,
} from '../types';

export interface EntityListParams extends CursorParams {
  q?: string;
  type?: string;
  hub?: boolean;
}

export interface RelationListParams extends CursorParams {
  q?: string;
  type?: string;
}

export const graphApi = {
  entityNames: (spaceId: string, kbId: string, params: CursorParams & { q?: string }) =>
    http.get<Page<GraphEntitySummary>>(`${kbBase(spaceId, kbId)}/graph/entities`, {
      query: { ...params },
    }),
  status: (spaceId: string, kbId: string) =>
    http.get<GraphStatusSummary>(`${kbBase(spaceId, kbId)}/graph/status`),
  evidence: (
    spaceId: string,
    kbId: string,
    params: CursorParams & { entity?: string; relation_id?: string },
    docId?: string,
  ) => {
    const base = kbBase(spaceId, kbId);
    const scope = docId ? `${base}/documents/${seg(docId)}` : base;
    return http.get<GraphEvidencePage>(`${scope}/graph/evidence`, { query: { ...params } });
  },
  settings: (spaceId: string, kbId: string) =>
    http.get<KbGraphSettings>(`${kbBase(spaceId, kbId)}/graph/settings`),

  updateSettings: (spaceId: string, kbId: string, body: KbGraphSettingsUpdate) =>
    http.put<KbGraphSettings>(`${kbBase(spaceId, kbId)}/graph/settings`, { body }),

  query: (spaceId: string, kbId: string, query: string, topK = 20) =>
    http.post<GraphQueryResult>(`${kbBase(spaceId, kbId)}/graph/query`, {
      body: { query, top_k: topK },
    }),

  stats: (spaceId: string, kbId: string) =>
    http.get<GraphStats>(`${kbBase(spaceId, kbId)}/graph/stats`),

  entityTypes: (spaceId: string, kbId: string) =>
    http.get<{ types: Array<{ name: string; count: number }> }>(
      `${kbBase(spaceId, kbId)}/graph/entity-types`,
    ),

  entities: (spaceId: string, kbId: string, params?: EntityListParams) =>
    http.get<Page<Entity>>(`${kbBase(spaceId, kbId)}/graph/entities`, {
      query: params ? { ...params } : undefined,
    }),

  entity: (spaceId: string, kbId: string, entityId: string) =>
    http.get<EntityDetail>(`${kbBase(spaceId, kbId)}/graph/entities/${seg(entityId)}`),

  entityRelations: (
    spaceId: string,
    kbId: string,
    entityId: string,
    params?: CursorParams,
  ) =>
    http.get<Page<Relation>>(
      `${kbBase(spaceId, kbId)}/graph/entities/${seg(entityId)}/relations`,
      { query: params ? { ...params } : undefined },
    ),

  relations: (spaceId: string, kbId: string, params?: RelationListParams) =>
    http.get<Page<Relation>>(`${kbBase(spaceId, kbId)}/graph/relations`, {
      query: params ? { ...params } : undefined,
    }),

  relation: (spaceId: string, kbId: string, relationId: string) =>
    http.get<RelationDetail>(`${kbBase(spaceId, kbId)}/graph/relations/${seg(relationId)}`),
};
