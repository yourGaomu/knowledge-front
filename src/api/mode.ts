export type ApiMode = 'real';

export const apiMode: ApiMode = 'real';

export const devScopeConfig = {
  mcpPublicUrl: import.meta.env.VITE_MCP_PUBLIC_URL || '',
};
