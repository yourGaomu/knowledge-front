import { ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@tanstack/react-query';
import {
  Alert,
  Button,
  Card,
  Col,
  Row,
  Space,
  Spin,
  Statistic,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { useState } from 'react';
import { api, qk } from '@/api';
import type { ComponentName, HealthReport } from '@/api/types';
import { ErrorState, PageHeader, StatusTag, TimeText } from '@/components';

const COMPONENT_LABELS: Record<ComponentName, string> = {
  api: 'Go API 主服务',
  worker: 'Asynq Worker 调度器',
  postgres: 'PostgreSQL 16 (系统真值库)',
  redis: 'Redis 7 (队列与缓存)',
  opensearch: 'OpenSearch (BM25 + kNN)',
  neo4j: 'Neo4j (知识图谱)',
  object_storage: 'MinIO / S3 对象存储',
  parser_light: 'Python 轻量解析节点',
  parser_heavy: 'Python 重型 OCR/VLM 解析节点',
};

export default function AdminHealthPage() {
  const [autoRefresh, setAutoRefresh] = useState(true);

  const healthQuery = useQuery({
    queryKey: qk.admin.health,
    queryFn: () => api.adminApi.health(),
    refetchInterval: autoRefresh ? 15_000 : false,
  });

  if (healthQuery.isError) {
    return <ErrorState error={healthQuery.error} onRetry={() => void healthQuery.refetch()} />;
  }

  const report: HealthReport | undefined = healthQuery.data;

  const overallBannerType =
    report?.status === 'ok' ? 'success' : report?.status === 'degraded' ? 'warning' : 'error';

  return (
    <div>
      <PageHeader
        title="系统健康与队列监控"
        subtitle="实时监控核心存储、检索引擎、Python gRPC 解析服务与 Asynq 队列积压状况。"
        polling={autoRefresh && healthQuery.isFetching}
        extra={
          <Space>
            <Space size={6}>
              <Typography.Text type="secondary">15s 自动刷新</Typography.Text>
              <Switch checked={autoRefresh} onChange={setAutoRefresh} />
            </Space>
            <Button
              icon={<ReloadOutlined />}
              loading={healthQuery.isFetching}
              onClick={() => void healthQuery.refetch()}
            >
              立即检测
            </Button>
          </Space>
        }
      />

      {healthQuery.isLoading ? (
        <div style={{ padding: 48, textAlign: 'center' }}>
          <Spin />
        </div>
      ) : (
        report && (
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <Alert
              type={overallBannerType}
              showIcon
              title={
                <Space>
                  <span>系统总体状态：</span>
                  <StatusTag kind="health" value={report.status} />
                </Space>
              }
              description={
                <span>
                  最近检测时间：<TimeText value={report.checked_at} />
                </span>
              }
            />

            <Row gutter={[12, 12]}>
              <Col xs={24} sm={8}>
                <Card size="small">
                  <Statistic
                    title="24h 入库解析成功率"
                    value={
                      report.metrics?.ingest_success_rate_24h !== undefined
                        ? (report.metrics.ingest_success_rate_24h * 100).toFixed(1)
                        : '—'
                    }
                    suffix={report.metrics?.ingest_success_rate_24h !== undefined ? '%' : undefined}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={8}>
                <Card size="small">
                  <Statistic
                    title="近 1h 检索 P95 延迟"
                    value={report.metrics?.search_p95_ms_1h ?? '—'}
                    suffix={report.metrics?.search_p95_ms_1h !== undefined ? 'ms' : undefined}
                  />
                </Card>
              </Col>
              <Col xs={24} sm={8}>
                <Card size="small">
                  <Statistic title="近 1h MCP 工具调用" value={report.metrics?.mcp_calls_1h ?? '—'} />
                </Card>
              </Col>
            </Row>

            <Card title="核心组件健康度">
              <Row gutter={[12, 12]} className="mk-stagger">
                {report.components.map((comp) => {
                  const pulseTone =
                    comp.status === 'ok'
                      ? 'is-green'
                      : comp.status === 'degraded'
                        ? 'is-amber'
                        : 'is-red';
                  return (
                    <Col key={comp.name} xs={24} sm={12} lg={8}>
                      <Card
                        size="small"
                        className="mk-health-card"
                        title={
                          <Space size={8}>
                            <span className={`mk-status-pulse ${pulseTone}`} />
                            <span>{COMPONENT_LABELS[comp.name] ?? comp.name}</span>
                          </Space>
                        }
                        extra={<StatusTag kind="health" value={comp.status} />}
                      >
                        <Space direction="vertical" size={4}>
                          <Space size={8} wrap>
                            {comp.latency_ms !== undefined && <Tag>延迟 {comp.latency_ms} ms</Tag>}
                            {comp.version && <Tag color="blue">{comp.version}</Tag>}
                          </Space>
                          {comp.message && (
                            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                              {comp.message}
                            </Typography.Text>
                          )}
                        </Space>
                      </Card>
                    </Col>
                  );
                })}
              </Row>
            </Card>

            <Card title="Asynq 任务队列状态">
              <Table
                rowKey="name"
                size="small"
                pagination={false}
                dataSource={report.queues}
                columns={[
                  {
                    title: '队列名称',
                    dataIndex: 'name',
                    render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
                  },
                  { title: '排队中 (pending)', dataIndex: 'pending', width: 150 },
                  { title: '执行中 (active)', dataIndex: 'active', width: 140 },
                  {
                    title: '24h 失败数',
                    dataIndex: 'failed_24h',
                    width: 130,
                    render: (n: number) =>
                      n > 0 ? <Tag color="error">{n}</Tag> : <Tag color="success">0</Tag>,
                  },
                  {
                    title: '最老等待时长',
                    dataIndex: 'oldest_pending_age_s',
                    width: 140,
                    render: (s: number) => `${s} s`,
                  },
                ]}
              />
            </Card>
          </Space>
        )
      )}
    </div>
  );
}
