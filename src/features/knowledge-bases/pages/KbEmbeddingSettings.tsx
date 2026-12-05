import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Select,
  Skeleton,
  Space,
  Tag,
} from 'antd';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { api, ApiError, qk } from '@/api';
import type {
  KbEmbeddingRebuild,
  KbEmbeddingSettings as Settings,
  KbEmbeddingUpdate,
} from '@/api/types';
import { ErrorState } from '@/components';
import { useBeforeUnload } from '@/hooks/useBeforeUnload';

const statusLabels: Record<KbEmbeddingRebuild['status'], string> = {
  pending: '排队中',
  running: '重建或同步变更中',
  ready: '等待切换',
  completed: '已生效',
  failed: '重建失败',
  cancelled: '已取消',
};

const failureLabels: Record<string, string> = {
  authorization_or_source_changed: '模型授权或文档状态已变更，请检查空间外发设置。',
  model_binding_invalid: '模型配置无效，请检查端点、凭证和向量参数。',
  shadow_unavailable: '影子索引暂时不可用。',
  shadow_identity_mismatch: '影子索引的物理身份已变化，请取消后重新发起。',
  shadow_bind_failed: '影子索引绑定未确认。',
  shadow_write_unconfirmed: '模型调用或向量写入尚未确认。',
  profile_mismatch: '重建配置与影子索引不一致，请取消后重新发起。',
  activation_failed: '索引切换暂未确认，系统将继续重试。',
};

type EmbeddingForm = Pick<
  KbEmbeddingUpdate,
  'model_version' | 'dimensions' | 'distance' | 'normalization'
> & {
  endpointId: string;
  credentialId: string;
  modelId: string;
};

export default function KbEmbeddingSettings({ spaceId, kbId }: { spaceId: string; kbId: string }) {
  const key = qk.kbEmbedding(spaceId, kbId);
  const queryClient = useQueryClient();
  const { modal, message } = App.useApp();
  const settings = useQuery({
    queryKey: key,
    queryFn: () => api.kbApi.getEmbedding(spaceId, kbId),
    refetchInterval: ({ state }) => (state.data?.pending ? 2500 : false),
  });
  const activeID = settings.data?.active?.id;
  const seenActiveID = useRef(activeID);
  useEffect(() => {
    if (activeID && seenActiveID.current !== activeID) {
      void queryClient.invalidateQueries({ queryKey: qk.kb(spaceId, kbId) });
      void queryClient.invalidateQueries({ queryKey: qk.kbs(spaceId).slice(0, 3) });
      void queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
    }
    seenActiveID.current = activeID;
  }, [activeID, kbId, queryClient, spaceId]);

  const cancel = useMutation({
    mutationFn: (version: number) => api.kbApi.cancelEmbeddingRebuild(spaceId, kbId, version),
    onSuccess: (next) => {
      queryClient.setQueryData(key, next);
      void queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
      message.success('已取消向量重建');
    },
    onError: (err) => {
      message.error(err.message);
      void settings.refetch();
    },
  });

  if (settings.isLoading)
    return (
      <Card title="Embedding 与向量索引">
        <Skeleton active />
      </Card>
    );
  if (settings.isError || !settings.data) {
    return (
      <Card title="Embedding 与向量索引">
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      </Card>
    );
  }

  const { version, active, pending } = settings.data;
  return (
    <Card title="Embedding 与向量索引">
      <Space orientation="vertical" size={16} style={{ width: '100%' }}>
        <Descriptions size="small" column={1}>
          <Descriptions.Item label="当前生效模型">
            {active
              ? `${active.binding.model_id} · ${active.model_version} · ${active.dimensions} 维`
              : '未设置知识库专属模型'}
          </Descriptions.Item>
          {pending && (
            <Descriptions.Item label="目标模型">
              <Space wrap>
                {pending.binding.model_id} · {pending.model_version} · {pending.dimensions} 维
                <Tag color={pending.failure_code ? 'warning' : 'processing'}>
                  {statusLabels[pending.status]}
                </Tag>
                <span>已写入 {pending.base_written} 个基线切片</span>
              </Space>
            </Descriptions.Item>
          )}
        </Descriptions>
        {pending?.failure_code && (
          <Alert
            type="warning"
            showIcon
            title={failureLabels[pending.failure_code] ?? '重建暂未完成，请刷新检查进度。'}
          />
        )}
        {pending ? (
          <Space wrap>
            <Button onClick={() => void settings.refetch()} loading={settings.isFetching}>
              刷新进度
            </Button>
            <Button
              danger
              loading={cancel.isPending}
              onClick={() =>
                modal.confirm({
                  title: '取消本次向量重建？',
                  content: '当前生效模型和索引仍可继续使用。',
                  okText: '确认取消重建',
                  onOk: () => cancel.mutateAsync(version).then(() => undefined),
                })
              }
            >
              取消重建
            </Button>
          </Space>
        ) : (
          <EmbeddingEditor
            key={`${spaceId}/${kbId}/${version}`}
            spaceId={spaceId}
            kbId={kbId}
            settings={settings.data}
          />
        )}
      </Space>
    </Card>
  );
}

function EmbeddingEditor({
  spaceId,
  kbId,
  settings,
}: {
  spaceId: string;
  kbId: string;
  settings: Settings;
}) {
  const [form] = Form.useForm<EmbeddingForm>();
  const endpointId = Form.useWatch('endpointId', form);
  const [dirty, setDirty] = useState(false);
  const queryClient = useQueryClient();
  const { message, modal } = App.useApp();
  const key = qk.kbEmbedding(spaceId, kbId);
  useBeforeUnload(dirty);

  const endpoints = useQuery({
    queryKey: qk.spaceEndpoints(spaceId),
    queryFn: () => api.modelsApi.listEndpoints(spaceId),
  });
  const credentials = useQuery({
    queryKey: qk.credentials(spaceId),
    queryFn: () => api.modelsApi.listCredentials(spaceId),
  });
  const policy = useQuery({
    queryKey: qk.egress(spaceId),
    queryFn: () => api.modelsApi.getEgressPolicy(spaceId),
  });
  const options = endpoints.data?.filter((item) => item.capabilities.includes('embedding')) ?? [];
  const endpoint = options.find((item) => item.id === endpointId);
  const keys =
    credentials.data?.filter(
      (item) =>
        item.status === 'active' &&
        item.endpoint_id === endpoint?.id &&
        item.endpoint_version === endpoint.version,
    ) ?? [];
  const granted =
    endpoint &&
    (endpoint.category === 'internal' ||
      (policy.data?.external_enabled &&
        policy.data.grants.some(
          (grant) =>
            grant.endpoint_id === endpoint.id &&
            grant.endpoint_version === endpoint.version &&
            grant.capabilities.includes('embedding'),
        )));
  const save = useMutation({
    mutationFn: (body: KbEmbeddingUpdate) => api.kbApi.requestEmbeddingRebuild(spaceId, kbId, body),
    onSuccess: (next) => {
      setDirty(false);
      queryClient.setQueryData(key, next);
      void queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
      message.success('已提交向量重建');
    },
    onError: (err) => {
      message.error(err.message);
      if (err instanceof ApiError && err.code === 'stale_settings_version')
        void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const error = endpoints.error || credentials.error || policy.error;
  if (error)
    return (
      <ErrorState
        error={error}
        onRetry={() => {
          void endpoints.refetch();
          void credentials.refetch();
          void policy.refetch();
        }}
      />
    );
  if (endpoints.isLoading || credentials.isLoading || policy.isLoading) return <Skeleton active />;

  const modelsLink = <Link to={`/s/${spaceId}/models`}>空间模型与外发设置</Link>;
  const active = settings.active;
  return (
    <Form<EmbeddingForm>
      form={form}
      layout="vertical"
      initialValues={{
        endpointId: active?.binding.endpoint_id,
        credentialId: active?.binding.credential_id,
        modelId: active?.binding.model_id,
        model_version: active?.model_version,
        dimensions: active?.dimensions,
        distance: active?.distance ?? 'cosinesimil',
        normalization: active?.normalization ?? 'unit_l2',
      }}
      onValuesChange={(changed: Partial<EmbeddingForm>) => {
        if ('endpointId' in changed) form.setFieldValue('credentialId', undefined);
        setDirty(true);
      }}
      onFinish={(values) => {
        const model = values.modelId.trim();
        const modelVersion = values.model_version.trim();
        if (
          !endpoint ||
          !granted ||
          !model ||
          !modelVersion ||
          !keys.some((item) => item.id === values.credentialId)
        ) {
          message.error('请选择有 Embedding 授权的当前端点、有效凭证，并填写完整模型信息');
          return;
        }
        const body: KbEmbeddingUpdate = {
          expected_settings_version: settings.version,
          binding: {
            endpoint_id: endpoint.id,
            endpoint_version: endpoint.version,
            credential_id: values.credentialId,
            model_id: model,
          },
          model_version: modelVersion,
          dimensions: values.dimensions,
          distance: values.distance,
          normalization: values.normalization,
        };
        modal.confirm({
          title: '提交向量重建？',
          content: `系统会将该库的有效切片发送给 ${endpoint.host} 生成向量。已有索引继续服务，追平后自动切换。`,
          okText: '确认重建',
          onOk: () => save.mutateAsync(body).then(() => undefined),
        });
      }}
    >
      {options.length === 0 && (
        <Alert type="info" showIcon title={<>请先配置 Embedding 端点和凭证。{modelsLink}</>} />
      )}
      {endpoint && (!granted || keys.length === 0) && (
        <Alert
          type="warning"
          showIcon
          title={<>当前端点缺少有效凭证或 Embedding 授权。{modelsLink}</>}
        />
      )}
      <Form.Item name="endpointId" label="Embedding 端点" rules={[{ required: true }]}>
        <Select options={options.map((item) => ({ label: item.name, value: item.id }))} />
      </Form.Item>
      <Form.Item name="credentialId" label="空间凭证" rules={[{ required: true }]}>
        <Select
          disabled={!endpoint}
          options={keys.map((item) => ({ label: item.name, value: item.id }))}
        />
      </Form.Item>
      <Form.Item
        name="modelId"
        label="模型 ID"
        rules={[{ required: true, whitespace: true, max: 200 }]}
      >
        <Input maxLength={200} />
      </Form.Item>
      <Form.Item
        name="model_version"
        label="模型版本或部署代次"
        rules={[{ required: true, whitespace: true, max: 256 }]}
      >
        <Input maxLength={256} />
      </Form.Item>
      <Space wrap align="start">
        <Form.Item
          name="dimensions"
          label="向量维度"
          rules={[{ required: true, type: 'integer', min: 1, max: 4096 }]}
        >
          <InputNumber min={1} max={4096} precision={0} />
        </Form.Item>
        <Form.Item name="distance" label="距离度量">
          <Select
            options={[
              { label: '余弦', value: 'cosinesimil' },
              { label: '欧氏距离', value: 'l2' },
            ]}
          />
        </Form.Item>
        <Form.Item name="normalization" label="归一化">
          <Select
            options={[
              { label: '单位向量', value: 'unit_l2' },
              { label: '关闭', value: 'none' },
            ]}
          />
        </Form.Item>
      </Space>
      <div>
        <Button
          type="primary"
          htmlType="submit"
          loading={save.isPending}
          disabled={!granted || keys.length === 0}
        >
          提交向量重建
        </Button>
      </div>
    </Form>
  );
}
