/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MCP_PUBLIC_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
