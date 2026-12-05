import type { SpaceRole } from './auth';
import type { ID, ISODateTime, UserRef } from './common';

export type KbVisibility = 'space_members' | 'restricted';

export interface KbAccess {
  can_read_content: boolean;
  can_download: boolean;
  can_manage: boolean;
  granted_explicitly: boolean;
}

export interface KbAccessGrant {
  user: UserRef; // 授权目标的成员摘要。
  role: SpaceRole; // 该成员当前的空间角色。
  content_access: boolean; // 受限策略使用的显式内容授权。
  download_original: boolean; // 为 Viewer 单授的原件下载权限。
  granted_by?: UserRef | null; // 最近一次授权操作者。
  granted_at?: ISODateTime | null; // 最近一次授权时间。
}

export interface KbGrantUpdate {
  content_access: boolean; // 替换后的显式内容授权。
  download_original: boolean; // 替换后的独立下载授权。
  confirm_self_grant?: boolean; // 管理员显式确认自授。
}

export interface KbChannels {
  bm25: boolean;
  vector: boolean;
  graph: boolean;
}

export interface KbStats {
  documents: number;
  published_documents: number;
  processing: number;
  failed: number;
  withdrawn: number;
  chunks: number;
  storage_bytes: number;
  graph_entities?: number;
  graph_relations?: number;
}

export interface KbManagementSummary {
  id: ID; // 库标识。
  space_id: ID; // 所属空间标识。
  name: string; // 知识库名称。
  description: string; // 管理用描述。
  tags: string[]; // 不参与鉴权的分类标签。
  status: 'active' | 'archived' | 'deleting'; // 生命周期状态。
  visibility: KbVisibility; // 内容访问策略。
  access: KbAccess; // 当前会话的有效权限。
  created_by: UserRef; // 创建者摘要。
  created_at: ISODateTime; // 创建时间。
  updated_at: ISODateTime; // 基础信息更新时间。
}

export interface KnowledgeBase extends KbManagementSummary {
  channels: KbChannels;
  readiness: {
    embedding_profile_configured: boolean;
    graph_extractor_configured: boolean;
    reindexing: boolean;
  };
  stats: KbStats;
  published_seq: number;
}

export interface KbCreateRequest {
  name: string;
  description?: string;
  tags?: string[];
  visibility?: KbVisibility;
  channels?: Partial<KbChannels>;
}

export interface ModelBinding {
  endpoint_id: ID;
  endpoint_version: number;
  credential_id: ID;
  model_id: string;
}

export interface KbEmbeddingRebuild {
  id: ID;
  binding: ModelBinding;
  model_version: string;
  dimensions: number;
  distance: 'cosinesimil' | 'l2';
  normalization: 'unit_l2' | 'none';
  profile_hash: string;
  status: 'pending' | 'running' | 'ready' | 'completed' | 'failed' | 'cancelled';
  base_written: number;
  failure_code?: string;
  created_at: ISODateTime;
  finished_at: ISODateTime | null;
}

export interface KbEmbeddingSettings {
  version: number;
  active: KbEmbeddingRebuild | null;
  pending: KbEmbeddingRebuild | null;
}

export type KbEmbeddingUpdate = Pick<
  KbEmbeddingRebuild,
  'binding' | 'model_version' | 'dimensions' | 'distance' | 'normalization'
> & { expected_settings_version: number };

export interface KbRerankSettings {
  version: number;
  enabled: boolean;
  binding: ModelBinding | null;
  candidate_limit: number;
  max_chars_per_candidate: number;
  timeout_ms: number;
}

export interface KbSettings {
  version: number;
  chunking: {
    max_chars: number;
    overlap_chars: number;
  };
  rerank: KbRerankSettings;
  analyzer_profile: { id: string; label: string };
}

export interface KbSettingsUpdate {
  expected_settings_version: number;
  rerank: Omit<KbRerankSettings, 'version'>;
}

export interface KbSettingsUpdateResult {
  settings: KbSettings;
  warnings: string[];
}
