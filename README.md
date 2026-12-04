# MyAI Knowledge 管理控制台前端

企业级多空间多知识库 RAG 管理控制台与只读 MCP 客户端配置门户，基于 React 19、TypeScript、Vite、Ant Design 6 与 TanStack Query 构建，直连后端 `/api/v1` 接口。

## 启动前准备

1. 确保后端 Go 服务已启动（默认监听 `http://127.0.0.1:8091`），或在 `front/.env.local` 中配置：

```dotenv
API_TARGET=http://127.0.0.1:8091
VITE_MCP_PUBLIC_URL=https://knowledge.example.internal/mcp
```

2. 安装依赖并启动开发服务器：

```bash
npm install
npm run dev
```

开发服务器默认运行在 `http://127.0.0.1:5173`，通过 Vite 代理将 `/api` 与 `/healthz` 转发到 `API_TARGET`。

## 常用脚本

- `npm run dev`：启动本地开发服务器
- `npm run build`：执行 TypeScript 类型检查与生产构建
- `npm run lint`：运行 ESLint 代码规范检查
- `npm run typecheck`：运行 TypeScript 类型检查（无输出）
- `npm run test`：运行 Vitest 单元测试
- `npm run e2e`：运行 Playwright 端到端测试

## 文档导航

- [接力规则与运行模式](docs/README.md)
- [REST API 契约](docs/02-api-contract.md)
- [前端路由、页面与状态流](docs/03-pages.md)
- [前端任务清单与交接记录](docs/04-tasks.md)
