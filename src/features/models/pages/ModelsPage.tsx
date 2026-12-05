import {
  CheckCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  SaveOutlined,
  StopOutlined,
  SyncOutlined,
} from '@ant-design/icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Checkbox,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { useEffect, useMemo, useState } from 'react';
import { ApiError, api, qk } from '@/api';
import type {
  Credential,
  CredentialKeyInput,
  EgressPolicyUpdate,
  ModelCapability,
  SpaceEndpointView,
} from '@/api/types';
import {
  ConfirmDangerModal,
  EgressDataNotice,
  EmptyState,
  ErrorState,
  PageHeader,
  StatusTag,
  TimeText,
} from '@/components';
import { useCurrentSpace } from '@/hooks/useCurrentSpace';
import { usePermission } from '@/hooks/usePermission';
import { useUrlState } from '@/hooks/useUrlState';

const CAPABILITY_LABELS: Record<ModelCapability, string> = {
  embedding: 'Embedding 向量化',
  rerank: 'Rerank 重排',
  graph_extraction: '图谱抽取',
  vlm: 'VLM 视觉解析',
  chat: '对话',
};

export default function ModelsPage() {
  const { message, modal } = AntdApp.useApp();
  const queryClient = useQueryClient();
  const { spaceId } = useCurrentSpace();
  const can = usePermission();
  const canWrite = can('model.manage');

  const [tab, setTab] = useUrlState('tab', 'egress');
  const [externalEnabled, setExternalEnabled] = useState(false);
  const [grantsMap, setGrantsMap] = useState<Record<string, ModelCapability[]>>({});

  const [createCredOpen, setCreateCredOpen] = useState(false);
  const [createCredForm] = Form.useForm<{
    endpoint_id: string;
    name: string;
    api_key: string;
    verify: boolean;
    model_id?: string;
  }>();

  const [rotatingCred, setRotatingCred] = useState<Credential | null>(null);
  const [rotateForm] = Form.useForm<{ api_key: string; verify: boolean; model_id?: string }>();
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testModel, setTestModel] = useState('');
  const [revokingCred, setRevokingCred] = useState<Credential | null>(null);

  const endpointsQuery = useQuery({
    queryKey: qk.spaceEndpoints(spaceId),
    queryFn: () => api.modelsApi.listEndpoints(spaceId),
    enabled: Boolean(spaceId),
  });

  const egressQuery = useQuery({
    queryKey: qk.egress(spaceId),
    queryFn: () => api.modelsApi.getEgressPolicy(spaceId),
    enabled: Boolean(spaceId),
  });

  const credsQuery = useQuery({
    queryKey: qk.credentials(spaceId),
    queryFn: () => api.modelsApi.listCredentials(spaceId),
    enabled: Boolean(spaceId),
  });

  useEffect(() => {
    if (egressQuery.data) {
      setExternalEnabled(egressQuery.data.external_enabled);
      const next: Record<string, ModelCapability[]> = {};
      for (const g of egressQuery.data.grants) {
        next[g.endpoint_id] = g.capabilities;
      }
      setGrantsMap(next);
    }
  }, [egressQuery.data]);

  const endpointMap = useMemo(() => {
    const map = new Map<string, SpaceEndpointView>();
    for (const ep of endpointsQuery.data ?? []) {
      map.set(ep.id, ep);
    }
    return map;
  }, [endpointsQuery.data]);

  const saveEgressMutation = useMutation({
    mutationFn: (body: EgressPolicyUpdate) => api.modelsApi.updateEgressPolicy(spaceId, body),
    onSuccess: async () => {
      message.success('外发授权策略已更新');
      await queryClient.invalidateQueries({ queryKey: qk.egress(spaceId) });
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '保存外发授权策略失败');
    },
  });

  const createCredMutation = useMutation({
    gcTime: 0,
    mutationFn: (body: CredentialKeyInput & { endpoint_id: string; name: string }) =>
      api.modelsApi.createCredential(spaceId, body),
    onSuccess: async () => {
      message.success('空间凭据已保存');
      setCreateCredOpen(false);
      createCredForm.resetFields();
      await queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '添加凭据失败');
    },
  });

  const verifyCredMutation = useMutation({
    mutationFn: ({ id, model_id }: { id: string; model_id?: string }) =>
      api.modelsApi.verifyCredential(spaceId, id, { model_id }),
    onSuccess: async (res) => {
      if (res.ok) {
        message.success(`连通性测试成功${res.latency_ms ? `（${res.latency_ms} ms）` : ''}`);
      } else {
        message.error(`验证失败：${res.message}`);
      }
      await queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '验证请求失败');
    },
  });

  const rotateCredMutation = useMutation({
    gcTime: 0,
    mutationFn: ({ id, ...input }: CredentialKeyInput & { id: string }) =>
      api.modelsApi.rotateCredential(spaceId, id, input),
    onSuccess: async () => {
      message.success('凭据密钥已轮换');
      setRotatingCred(null);
      rotateForm.resetFields();
      await queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '轮换凭据失败');
    },
  });

  const revokeCredMutation = useMutation({
    mutationFn: (id: string) => api.modelsApi.revokeCredential(spaceId, id),
    onSuccess: async () => {
      message.success('凭据已吊销');
      setRevokingCred(null);
      await queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'credential_in_use') {
        const bindings = Array.isArray(err.details?.bindings)
          ? (err.details?.bindings as string[])
          : [];
        setRevokingCred(null);
        modal.error({
          title: '凭据仍在被知识库使用，无法吊销',
          content: (
            <div>
              <Typography.Paragraph>
                请先将以下知识库切换至其他凭据或端点后重试：
              </Typography.Paragraph>
              <ul>
                {bindings.map((b) => (
                  <li key={b}>
                    <Typography.Text code>{b}</Typography.Text>
                  </li>
                ))}
              </ul>
            </div>
          ),
        });
        return;
      }
      message.error(err instanceof Error ? err.message : '吊销凭据失败');
    },
  });

  const handleSaveEgress = () => {
    const grants = Object.entries(grantsMap)
      .filter(([id, caps]) => caps.length > 0 && endpointMap.get(id)?.category === 'external')
      .map(([endpoint_id, capabilities]) => ({
        endpoint_id,
        endpoint_version: endpointMap.get(endpoint_id)?.version,
        capabilities,
      }));

    if (externalEnabled && grants.length > 0) {
      modal.confirm({
        title: '确认启用外部云端模型外发授权',
        okText: '确认保存外发策略',
        cancelText: '返回修改',
        width: 560,
        content: (
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            <Alert
              type="warning"
              showIcon
              title="启用后，所选能力对应的切片文本/查询文本/VLM 选定页面图像将发送至下列外部主机"
            />
            <Descriptions size="small" column={1} bordered>
              {grants.map((g) => {
                const ep = endpointMap.get(g.endpoint_id);
                return (
                  <Descriptions.Item
                    key={g.endpoint_id}
                    label={`${ep?.name ?? g.endpoint_id} (${ep?.host ?? 'unknown'})`}
                  >
                    {g.capabilities.map((c) => CAPABILITY_LABELS[c] ?? c).join('、')}
                  </Descriptions.Item>
                );
              })}
            </Descriptions>
          </Space>
        ),
        onOk: () => saveEgressMutation.mutateAsync({ external_enabled: externalEnabled, grants }),
      });
      return;
    }

    saveEgressMutation.mutate({ external_enabled: externalEnabled, grants });
  };

  const credColumns: ColumnsType<Credential> = [
    {
      title: '凭据名称 / 脱敏密钥',
      key: 'name',
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          <Space size={6}>
            <Typography.Text strong>{r.name}</Typography.Text>
            {r.owner === 'platform_shared' ? (
              <Tag color="cyan">平台共享（只读）</Tag>
            ) : (
              <Tag color="blue">空间 BYOK</Tag>
            )}
          </Space>
          <Typography.Text code>{r.masked_key}</Typography.Text>
        </Space>
      ),
    },
    {
      title: '所属端点',
      render: (_, r) => {
        const endpoint = endpointMap.get(r.endpoint_id);
        return (
          <Space direction="vertical" size={2}>
            <span>{r.endpoint_name}</span>
            {endpoint && r.endpoint_version != null && endpoint.version !== r.endpoint_version && (
              <Tag color="warning">端点已更新，请确认后轮换</Tag>
            )}
          </Space>
        );
      },
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (st: Credential['status']) => <StatusTag kind="credential" value={st} />,
    },
    {
      title: '绑定知识库数',
      dataIndex: 'bindings_count',
      width: 120,
      render: (n: number) => `${n} 个`,
    },
    {
      title: '最近连通性检查',
      key: 'verified',
      width: 210,
      render: (_, r) => (
        <Space direction="vertical" size={2}>
          {r.last_verified_at ? (
            <TimeText value={r.last_verified_at} />
          ) : (
            <Typography.Text type="secondary">未测试</Typography.Text>
          )}
          {r.last_verify && (
            <Typography.Text
              type={r.last_verify.ok ? 'success' : 'danger'}
              style={{ fontSize: 12 }}
            >
              {r.last_verify.message}
            </Typography.Text>
          )}
        </Space>
      ),
    },
    {
      title: '操作',
      key: 'actions',
      width: 210,
      render: (_, r) => {
        const isSpaceOwned = r.owner === 'space';
        return (
          <Space size={4}>
            <Button
              type="link"
              size="small"
              icon={<CheckCircleOutlined />}
              disabled={!canWrite || !isSpaceOwned || r.status === 'revoked'}
              loading={verifyCredMutation.isPending}
              onClick={() => {
                setTestModel('');
                setTestingId(r.id);
              }}
            >
              测试
            </Button>
            {canWrite && isSpaceOwned && (
              <>
                <Button
                  type="link"
                  size="small"
                  icon={<SyncOutlined />}
                  disabled={r.status === 'revoked' || !endpointMap.has(r.endpoint_id)}
                  onClick={() => {
                    rotateForm.setFieldsValue({ api_key: '', verify: true, model_id: undefined });
                    setRotatingCred(r);
                  }}
                >
                  轮换
                </Button>
                <Button
                  type="link"
                  danger
                  size="small"
                  icon={<StopOutlined />}
                  disabled={r.status === 'revoked'}
                  onClick={() => setRevokingCred(r)}
                >
                  吊销
                </Button>
              </>
            )}
          </Space>
        );
      },
    },
  ];

  const endpointColumns: ColumnsType<SpaceEndpointView> = [
    {
      title: '端点名称',
      dataIndex: 'name',
      render: (v: string) => <Typography.Text strong>{v}</Typography.Text>,
    },
    {
      title: '网络分类',
      dataIndex: 'category',
      width: 110,
      render: (c: SpaceEndpointView['category']) => (
        <StatusTag kind="endpoint_category" value={c} />
      ),
    },
    {
      title: '适配器',
      dataIndex: 'adapter',
      render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
    },
    {
      title: '目标 Host',
      dataIndex: 'host',
      render: (v: string) => <Typography.Text code>{v}</Typography.Text>,
    },
    {
      title: '支持能力',
      dataIndex: 'capabilities',
      render: (capsList: ModelCapability[]) => (
        <Space size={4} wrap>
          {capsList.map((c) => (
            <Tag key={c}>{CAPABILITY_LABELS[c] ?? c}</Tag>
          ))}
        </Space>
      ),
    },
    {
      title: '共享凭据',
      dataIndex: 'shared_credential_available',
      width: 110,
      render: (ok: boolean) => (ok ? <Tag color="green">平台已提供</Tag> : <Tag>需自备</Tag>),
    },
    {
      title: '版本 / 状态',
      key: 'ver',
      width: 110,
      render: (_, r) => (
        <Space size={6}>
          <Tag>v{r.version}</Tag>
          <Tag color={r.status === 'active' ? 'success' : 'default'}>
            {r.status === 'active' ? '可用' : '停用'}
          </Tag>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="模型与外发策略 (BYOK)"
        subtitle="管理空间模型密钥、合成连接验证和外发授权。知识库可绑定凭证用于检索重排。"
      />

      <Card styles={{ body: { paddingTop: 8 } }}>
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={[
            {
              key: 'egress',
              label: '外发授权策略',
              children:
                egressQuery.isError || endpointsQuery.isError ? (
                  <ErrorState
                    error={egressQuery.error || endpointsQuery.error}
                    onRetry={() => {
                      void egressQuery.refetch();
                      void endpointsQuery.refetch();
                    }}
                  />
                ) : (
                  <Space direction="vertical" size={16} style={{ width: '100%' }}>
                    <EgressDataNotice />

                    <Card
                      size="small"
                      title="空间外发开关与端点能力授权"
                      extra={
                        canWrite && (
                          <Button
                            type="primary"
                            icon={<SaveOutlined />}
                            loading={saveEgressMutation.isPending}
                            onClick={handleSaveEgress}
                          >
                            保存授权策略
                          </Button>
                        )
                      }
                    >
                      <Space direction="vertical" size={16} style={{ width: '100%' }}>
                        <Space align="center">
                          <Switch
                            checked={externalEnabled}
                            disabled={!canWrite}
                            onChange={setExternalEnabled}
                          />
                          <Typography.Text strong>
                            允许向平台登记的「外部」模型端点发送数据（默认关闭）
                          </Typography.Text>
                        </Space>

                        <Table<SpaceEndpointView>
                          rowKey="id"
                          size="small"
                          pagination={false}
                          loading={endpointsQuery.isLoading || egressQuery.isLoading}
                          dataSource={endpointsQuery.data ?? []}
                          columns={[
                            {
                              title: '端点名称',
                              key: 'name',
                              render: (_, ep) => (
                                <Space direction="vertical" size={2}>
                                  <Space size={6}>
                                    <Typography.Text strong>{ep.name}</Typography.Text>
                                    <StatusTag kind="endpoint_category" value={ep.category} />
                                  </Space>
                                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                                    Host: {ep.host} · {ep.adapter}
                                  </Typography.Text>
                                </Space>
                              ),
                            },
                            {
                              title: '授权给本空间的能力',
                              key: 'grants',
                              render: (_, ep) => {
                                if (ep.category === 'internal') {
                                  return (
                                    <Typography.Text type="secondary">
                                      使用平台批准的内网能力
                                    </Typography.Text>
                                  );
                                }
                                return (
                                  <Checkbox.Group
                                    disabled={
                                      !canWrite || !externalEnabled || ep.status !== 'active'
                                    }
                                    value={grantsMap[ep.id] ?? []}
                                    options={ep.capabilities.map((cap) => ({
                                      value: cap,
                                      label: CAPABILITY_LABELS[cap] ?? cap,
                                    }))}
                                    onChange={(vals) =>
                                      setGrantsMap((prev) => ({
                                        ...prev,
                                        [ep.id]: vals as ModelCapability[],
                                      }))
                                    }
                                  />
                                );
                              },
                            },
                          ]}
                        />
                      </Space>
                    </Card>
                  </Space>
                ),
            },
            {
              key: 'credentials',
              label: '凭据管理 (BYOK)',
              children: credsQuery.isError ? (
                <ErrorState error={credsQuery.error} onRetry={() => void credsQuery.refetch()} />
              ) : (
                <div>
                  <Space
                    style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }}
                  >
                    <Typography.Text type="secondary">
                      空间管理员可为已登记的模型端点录入空间级 API Key（仅加密保存，界面永久脱敏）。
                    </Typography.Text>
                    <Space>
                      <Button
                        icon={<ReloadOutlined />}
                        onClick={() => void credsQuery.refetch()}
                        loading={credsQuery.isFetching}
                      >
                        刷新
                      </Button>
                      {canWrite && (
                        <Button
                          type="primary"
                          icon={<PlusOutlined />}
                          onClick={() => {
                            createCredForm.setFieldsValue({ verify: true });
                            setCreateCredOpen(true);
                          }}
                        >
                          新增空间凭据
                        </Button>
                      )}
                    </Space>
                  </Space>

                  <Table<Credential>
                    rowKey="id"
                    loading={credsQuery.isLoading}
                    dataSource={credsQuery.data ?? []}
                    columns={credColumns}
                    pagination={false}
                    locale={{ emptyText: <EmptyState description="暂无空间或平台共享凭据" /> }}
                  />
                </div>
              ),
            },
            {
              key: 'endpoints',
              label: '可用模型端点目录',
              children: endpointsQuery.isError ? (
                <ErrorState
                  error={endpointsQuery.error}
                  onRetry={() => void endpointsQuery.refetch()}
                />
              ) : (
                <Table<SpaceEndpointView>
                  rowKey="id"
                  loading={endpointsQuery.isLoading}
                  dataSource={endpointsQuery.data ?? []}
                  columns={endpointColumns}
                  pagination={false}
                  locale={{
                    emptyText: <EmptyState description="平台管理员尚未为当前空间分配可用端点" />,
                  }}
                />
              ),
            },
          ]}
        />
      </Card>

      <Modal
        open={createCredOpen}
        title="新增空间模型凭据 (BYOK)"
        okText="保存凭据"
        cancelText="取消"
        confirmLoading={createCredMutation.isPending}
        onOk={async () => {
          const v = await createCredForm.validateFields();
          createCredMutation.mutate({
            endpoint_id: v.endpoint_id,
            name: v.name.trim(),
            api_key: v.api_key.trim(),
            verify: v.verify,
            endpoint_version: endpointMap.get(v.endpoint_id)?.version,
            model_id: v.model_id?.trim() || undefined,
          });
        }}
        onCancel={() => setCreateCredOpen(false)}
        destroyOnHidden
      >
        <Form form={createCredForm} layout="vertical">
          <Form.Item
            name="endpoint_id"
            label="目标模型端点"
            rules={[{ required: true, message: '请选择模型端点' }]}
          >
            <Select
              placeholder="选择平台登记的模型端点"
              options={(endpointsQuery.data ?? [])
                .filter((e) => e.status === 'active')
                .map((e) => ({
                  value: e.id,
                  label: `${e.name} (${e.host})`,
                }))}
            />
          </Form.Item>
          <Form.Item
            name="name"
            label="凭据名称"
            rules={[{ required: true, message: '请输入凭据名称' }]}
          >
            <Input placeholder="例如：研发部 OpenAI Embedding Key" maxLength={60} />
          </Form.Item>
          <Form.Item
            name="api_key"
            label="API Key"
            preserve={false}
            rules={[{ required: true, message: '请输入 API Key' }]}
          >
            <Input.Password placeholder="保存后仅展示前后脱敏摘要" autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="verify" valuePropName="checked">
            <Checkbox>保存时自动向端点发起一次最小连通性校验</Checkbox>
          </Form.Item>
          <Form.Item name="model_id" label="测试模型（可选）">
            <Input maxLength={200} placeholder="留空使用适配器默认测试模型" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={Boolean(rotatingCred)}
        title={rotatingCred ? `轮换凭据密钥 · ${rotatingCred.name}` : '轮换凭据'}
        okText="确认轮换"
        cancelText="取消"
        confirmLoading={rotateCredMutation.isPending}
        onOk={async () => {
          if (!rotatingCred) return;
          const v = await rotateForm.validateFields();
          rotateCredMutation.mutate({
            id: rotatingCred.id,
            api_key: v.api_key.trim(),
            verify: v.verify,
            endpoint_version: endpointMap.get(rotatingCred.endpoint_id)?.version,
            model_id: v.model_id?.trim() || undefined,
          });
        }}
        onCancel={() => setRotatingCred(null)}
        destroyOnHidden
      >
        <Form form={rotateForm} layout="vertical">
          {rotatingCred &&
            endpointMap.get(rotatingCred.endpoint_id)?.version !==
              rotatingCred.endpoint_version && (
              <Alert
                type="warning"
                showIcon
                title={`确认将新密钥绑定到 ${endpointMap.get(rotatingCred.endpoint_id)?.host ?? '当前端点'}（版本 ${endpointMap.get(rotatingCred.endpoint_id)?.version ?? '未知'}）`}
              />
            )}
          <Form.Item
            name="api_key"
            label="新 API Key"
            preserve={false}
            rules={[{ required: true, message: '请输入新的 API Key' }]}
          >
            <Input.Password placeholder="输入新密钥" autoComplete="new-password" />
          </Form.Item>
          <Form.Item name="verify" valuePropName="checked">
            <Checkbox>轮换前验证新密钥有效性</Checkbox>
          </Form.Item>
          <Form.Item name="model_id" label="测试模型（可选）">
            <Input maxLength={200} placeholder="留空使用适配器默认测试模型" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        open={testingId !== null}
        title="验证模型凭据"
        okText="执行验证"
        cancelText="取消"
        confirmLoading={verifyCredMutation.isPending}
        onOk={async () => {
          if (testingId === null) return;
          try {
            await verifyCredMutation.mutateAsync({
              id: testingId,
              model_id: testModel.trim() || undefined,
            });
            setTestingId(null);
          } catch {
            // 验证失败由 mutation 显示，保留表单供修改。
          }
        }}
        onCancel={() => setTestingId(null)}
      >
        <Space direction="vertical">
          <Typography.Text>
            会向批准端点发送一条合成样例。可指定企业端点实际支持的模型。
          </Typography.Text>
          <Input
            aria-label="测试模型"
            maxLength={200}
            value={testModel}
            onChange={(event) => setTestModel(event.target.value)}
            placeholder="留空使用适配器默认测试模型"
          />
        </Space>
      </Modal>

      <ConfirmDangerModal
        open={Boolean(revokingCred)}
        title="确认吊销凭据"
        description={
          revokingCred
            ? `确定吊销「${revokingCred.name}」吗？若仍有知识库绑定该凭据，系统将拒绝吊销并列出关联知识库。`
            : ''
        }
        confirmText="确认吊销"
        loading={revokeCredMutation.isPending}
        onConfirm={async () => {
          if (revokingCred) await revokeCredMutation.mutateAsync(revokingCred.id);
        }}
        onCancel={() => setRevokingCred(null)}
      />
    </div>
  );
}
