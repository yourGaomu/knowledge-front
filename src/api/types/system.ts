import type { McpTool } from './mcp';

export type FeatureFlag =
  | 'auth'
  | 'spaces'
  | 'members'
  | 'kb_crud'
  | 'upload'
  | 'text_import'
  | 'url_import'
  | 'versions'
  | 'reparse'
  | 'withdraw'
  | 'restore'
  | 'retry'
  | 'cancel'
  | 'chunk_edit'
  | 'chunk_toggle'
  | 'ir_preview'
  | 'pdf_preview'
  | 'batches'
  | 'metadata_schema'
  | 'search'
  | 'rerank'
  | 'graph'
  | 'mcp_tokens'
  | 'byok'
  | 'audit'
  | 'platform_admin'
  | 'password_reset'
  | 'invite_email';

export interface McpToolDef {
  name: McpTool;
  title: string;
  description: string;
  requires_graph?: boolean;
}

export interface Capabilities {
  upload: {
    max_file_bytes: number;
    allowed_extensions: string[];
    max_files_per_batch: number;
    max_concurrent_uploads: number;
  };
  text_import: { max_chars: number };
  url_import: { enabled: boolean; max_bytes: number };
  metadata: {
    max_fields_per_kb: number;
    max_attrs_per_doc: number;
    max_value_length: number;
    max_tags_per_doc: number;
  };
  invitation: { expires_in_hours: number };
  password_policy: { min_length: number; require_classes: number };
  features: Record<FeatureFlag, boolean>;
  mcp: {
    tools: McpToolDef[];
    endpoint_url: string;
    max_rate_limit_per_minute: number;
    max_response_tokens: number;
  };
}
