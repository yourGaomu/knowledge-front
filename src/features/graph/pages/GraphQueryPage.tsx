import { useMutation, useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Descriptions, Form, Input, Space, Tabs } from 'antd';
import { api } from '@/api';
import { useCapabilities } from '@/hooks/useCapabilities';
import { useCurrentKb } from '@/hooks/useCurrentKb';
import { ErrorState } from '@/components';
import { GraphEvidenceTable } from '../components/GraphEvidenceTable';
import { GraphEvidenceBrowser } from '../components/GraphEvidenceBrowser';
import { GraphEntityBrowser } from '../components/GraphEntityBrowser';

export default function GraphQueryPage() {
  const { spaceId, kbId, data: kb } = useCurrentKb();
  const { data: caps } = useCapabilities();
  // 切换知识库时重新挂载表单和结果，避免保留上一库的证据。
  if (!caps?.features.graph_query || !kb?.channels.graph) return null;
  const search = <EvidenceSearch spaceId={spaceId} kbId={kbId} />;
  if (!caps.features.graph_browse)
    return <EvidenceSearch key={`${spaceId}/${kbId}`} spaceId={spaceId} kbId={kbId} />;
  return (
    <Tabs
      key={`${spaceId}/${kbId}`}
      items={[
        {
          key: 'browse',
          label: '浏览关系证据',
          children: (
            <Space orientation="vertical" size={16} style={{ width: '100%' }}>
              <GraphStatus spaceId={spaceId} kbId={kbId} />
              <GraphEvidenceBrowser spaceId={spaceId} kbId={kbId} />
            </Space>
          ),
        },
        {
          key: 'entities',
          label: '实体列表',
          children: <GraphEntityBrowser spaceId={spaceId} kbId={kbId} />,
        },
        { key: 'query', label: '按问句查询', children: search },
      ]}
    />
  );
}

function GraphStatus({ spaceId, kbId }: { spaceId: string; kbId: string }) {
  const { data } = useQuery({
    queryKey: ['spaces', spaceId, 'kb', kbId, 'graph', 'status'],
    queryFn: () => api.graphApi.status(spaceId, kbId),
  });
  if (!data) return null;
  return (
    <Descriptions
      size="small"
      items={[
        { key: 'ready', label: '同步完成', children: data.documents.ready },
        {
          key: 'active',
          label: '排队或处理中',
          children: data.documents.pending + data.documents.running,
        },
        {
          key: 'attention',
          label: '失败或超预算',
          children: data.documents.failed + data.documents.budget_exceeded,
        },
        { key: 'calls', label: '今日已预留抽取请求', children: data.calls_today },
        ...(data.usage_reported_calls_today !== undefined
          ? [
              {
                key: 'usage',
                label: '供应商已报告 Token',
                children:
                  data.input_tokens_today != null && data.output_tokens_today != null
                    ? `输入 ${data.input_tokens_today.toLocaleString()} · 输出 ${data.output_tokens_today.toLocaleString()}（${data.usage_reported_calls_today} 次）`
                    : '暂无报告',
              },
            ]
          : []),
      ]}
    />
  );
}

function EvidenceSearch({ spaceId, kbId }: { spaceId: string; kbId: string }) {
  const search = useMutation({
    mutationFn: (text: string) => api.graphApi.query(spaceId, kbId, text),
  });

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <Card title="关系与来源">
        <Form<{ query: string }>
          layout="vertical"
          onFinish={({ query }) => search.mutate(query.trim())}
        >
          <Form.Item
            name="query"
            label="实体名或问句"
            rules={[{ required: true, whitespace: true }]}
          >
            <Input maxLength={1000} placeholder="例如：报销差旅费需要谁审批？" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={search.isPending}>
            查询关系
          </Button>
        </Form>
      </Card>
      {search.isError && <ErrorState error={search.error} />}
      {search.data?.truncated && <Alert type="info" title="已达到结果上限，可缩小查询范围。" />}
      {search.isSuccess && (
        <GraphEvidenceTable spaceId={spaceId} kbId={kbId} items={search.data.items} />
      )}
    </Space>
  );
}
