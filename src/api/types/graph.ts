import type { Locator } from './chunk';
import type { ID, ISODateTime, Page } from './common';
import type { GraphStatus } from './document';
import type { ModelBinding } from './kb';

export interface KbGraphSettings {
  version: number; // 当前图谱设置版本。
  enabled: boolean; // 是否为该库抽取证据。
  binding: ModelBinding | null; // 批准端点、空间凭证和模型引用，关闭时为空。
}

export type KbGraphSettingsUpdate = Pick<KbGraphSettings, 'enabled' | 'binding'> & {
  expected_settings_version: number; // 编辑时读取的设置版本。
};

export interface GraphQueryEvidence {
  relation_id: ID;
  subject: string;
  relation: string;
  object: string;
  document_id: ID;
  document_title: string;
  version_id: ID;
  chunk_id: ID;
  revision: number;
  text: string;
  span: [number, number];
  locator: Locator;
}

export interface GraphEntitySummary {
  id: ID; // 实体 UUID。
  name: string; // 当前规范名。
  aliases: string[]; // 已由当前来源证据复核的别名。
  aliases_truncated: boolean; // true 表示该实体还有超过响应上限的别名。
}

export interface GraphQueryResult {
  items: GraphQueryEvidence[];
  truncated: boolean;
}

export interface GraphEvidencePage extends Page<GraphQueryEvidence> {
  version_id?: ID; // 当前生效文档版本，整库浏览省略。
  graph_status?: GraphStatus; // 当前文档的抽取状态，整库浏览省略。
}

export interface GraphStatusSummary {
  documents: Record<GraphStatus, number>; // 各抽取状态的当前文档数。
  calls_today: number; // 当前库 UTC 日已预留的请求数。
  input_bytes_today: number; // 当前库 UTC 日已预留的原文 UTF-8 字节数。
  settled_calls_today?: number; // 今日已有调用结果的预留数。
  usage_reported_calls_today?: number; // 今日供应商已报告 Token 用量的调用数。
  input_tokens_today?: number | null; // 已报告的输入合计，无报告时为空。
  output_tokens_today?: number | null; // 已报告的输出合计，无报告时为空。
}

export interface EntityRef {
  id: ID;
  name: string;
  type: string;
}

export interface Entity extends EntityRef {
  kb_id: ID;
  normalized_name: string;
  aliases: string[];
  degree: number;
  evidence_count: number;
  is_hub: boolean;
  updated_at: ISODateTime;
}

export interface Relation {
  id: ID;
  source: EntityRef;
  target: EntityRef;
  type: string;
  evidence_count: number;
  confidence?: number | null;
}

export interface Evidence {
  chunk_id: ID;
  document_id: ID;
  version_id: ID;
  document_title: string;
  text: string;
  span?: [number, number] | null;
  locator: Locator;
  extractor: { kind: 'llm' | 'rule'; model_id?: string; prompt_version?: string };
  valid: boolean;
}

export interface EntityDetail extends Entity {
  evidence: Evidence[];
  top_relations: Relation[];
}

export interface RelationDetail extends Relation {
  evidence: Evidence[];
}

export interface GraphStats {
  entities: number;
  relations: number;
  documents: {
    ready: number;
    pending: number;
    running: number;
    failed: number;
    budget_exceeded: number;
    disabled: number;
  };
  budget: {
    used_tokens_today: number;
    tokens_per_day: number;
    status: 'ok' | 'throttled' | 'exceeded';
  };
  dictionary: {
    generation: number;
    loaded_at?: ISODateTime | null;
  };
}

export interface DocumentGraph {
  version_id: ID | null;
  graph_status: GraphStatus;
  entities: Array<Entity & { evidence_in_document: number }>;
  relations_count: number;
}
