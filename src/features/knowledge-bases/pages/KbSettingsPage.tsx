import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Form,
  Input,
  InputNumber,
  Select,
  Skeleton,
  Space,
  Switch,
  Tag,
} from 'antd';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, api, qk } from '@/api';
import type { KbRerankSettings, KbSettings } from '@/api/types';
import { ErrorState } from '@/components';
import { useBeforeUnload } from '@/hooks/useBeforeUnload';
import { useCurrentKb } from '@/hooks/useCurrentKb';
import { useCapabilities } from '@/hooks/useCapabilities';
import KbEmbeddingSettings from './KbEmbeddingSettings';
import KbGraphSettings from './KbGraphSettings';

interface RerankForm {
  enabled: boolean;
  endpointId?: string;
  credentialId?: string;
  modelId?: string;
  candidateLimit: number;
  maxChars: number;
  timeoutMs: number;
}

function fromSettings(settings: KbSettings): RerankForm {
  const rank = settings.rerank;
  return {
    enabled: rank.enabled,
    endpointId: rank.binding?.endpoint_id,
    credentialId: rank.binding?.credential_id,
    modelId: rank.binding?.model_id,
    candidateLimit: rank.candidate_limit,
    maxChars: rank.max_chars_per_candidate,
    timeoutMs: rank.timeout_ms,
  };
}

export default function KbSettingsPage() {
  const { spaceId, kbId } = useCurrentKb();
  const { data: caps } = useCapabilities();
  const queryClient = useQueryClient();
  const { message, modal } = AntdApp.useApp();
  const [form] = Form.useForm<RerankForm>();
  const [dirty, setDirty] = useState(false);
  const [expectedVersion, setExpectedVersion] = useState<number | null>(null);
  const [unbinding, setUnbinding] = useState(false);
  const endpointId = Form.useWatch('endpointId', form);
  useBeforeUnload(dirty);

  const settings = useQuery({
    queryKey: qk.kbSettings(spaceId, kbId),
    queryFn: () => api.kbApi.getSettings(spaceId, kbId),
    enabled: Boolean(spaceId && kbId),
  });
  const endpoints = useQuery({
    queryKey: qk.spaceEndpoints(spaceId),
    queryFn: () => api.modelsApi.listEndpoints(spaceId),
    enabled: Boolean(spaceId),
  });
  const credentials = useQuery({
    queryKey: qk.credentials(spaceId),
    queryFn: () => api.modelsApi.listCredentials(spaceId),
    enabled: Boolean(spaceId),
  });
  const policy = useQuery({
    queryKey: qk.egress(spaceId),
    queryFn: () => api.modelsApi.getEgressPolicy(spaceId),
    enabled: Boolean(spaceId),
  });

  useEffect(() => {
    form.resetFields();
    setDirty(false);
    setExpectedVersion(null);
  }, [form, spaceId, kbId]);

  useEffect(() => {
    if (settings.data && !dirty) {
      form.setFieldsValue(fromSettings(settings.data));
      setExpectedVersion(settings.data.version);
    }
  }, [form, settings.data, dirty]);

  const save = useMutation({
    mutationFn: (rerank: Omit<KbRerankSettings, 'version'>) =>
      api.kbApi.updateSettings(spaceId, kbId, {
        expected_settings_version: expectedVersion!,
        rerank,
      }),
    onSuccess: ({ settings: updated }) => {
      queryClient.setQueryData(qk.kbSettings(spaceId, kbId), updated);
      setDirty(false);
      message.success('知识库重排设置已保存');
      void queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
    },
    onError: (error) => {
      message.error(error instanceof Error ? error.message : '保存重排设置失败');
      if (error instanceof ApiError && error.code === 'stale_settings_version') {
        void settings.refetch();
      }
    },
  });

  if (settings.isLoading) return <Skeleton active paragraph={{ rows: 6 }} />;
  if (settings.isError || !settings.data) {
    return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  }

  const current = settings.data;
  const availableEndpoints = (endpoints.data ?? []).filter((item) =>
    item.capabilities.includes('rerank'),
  );
  const selectedEndpoint = availableEndpoints.find((item) => item.id === endpointId);
  const availableCredentials = (credentials.data ?? []).filter(
    (item) =>
      item.status === 'active' &&
      item.endpoint_id === endpointId &&
      selectedEndpoint?.version != null &&
      item.endpoint_version === selectedEndpoint.version,
  );
  const externalGranted =
    selectedEndpoint?.category !== 'external' ||
    Boolean(
      policy.data?.external_enabled &&
      policy.data.grants.some(
        (grant) =>
          grant.endpoint_id === endpointId &&
          grant.endpoint_version === selectedEndpoint.version &&
          grant.capabilities.includes('rerank'),
      ),
    );
  const queryError = endpoints.error || credentials.error || policy.error;

  const submit = (values: RerankForm) => {
    const modelId = values.modelId?.trim();
    const stored = current.rerank.binding;
    const keepStored =
      stored &&
      stored.endpoint_id === values.endpointId &&
      stored.credential_id === values.credentialId &&
      stored.model_id === modelId;
    const selectedCredential = availableCredentials.find((item) => item.id === values.credentialId);
    const binding =
      selectedEndpoint && selectedCredential && modelId
        ? {
            endpoint_id: selectedEndpoint.id,
            endpoint_version: selectedEndpoint.version,
            credential_id: selectedCredential.id,
            model_id: modelId,
          }
        : keepStored
          ? stored
          : null;
    if (
      values.enabled &&
      (!binding || !selectedEndpoint || !selectedCredential || !externalGranted)
    ) {
      message.error('请选择符合当前端点版本的凭证，并确认已授予重排外发能力');
      return;
    }

    const next = {
      enabled: values.enabled,
      binding,
      candidate_limit: values.candidateLimit,
      max_chars_per_candidate: values.maxChars,
      timeout_ms: values.timeoutMs,
    };
    const changedExternalBinding =
      values.enabled &&
      selectedEndpoint?.category === 'external' &&
      (!current.rerank.enabled ||
        !keepStored ||
        stored?.endpoint_version !== binding?.endpoint_version);
    if (changedExternalBinding) {
      modal.confirm({
        title: '确认启用外部模型重排',
        content: `单库检索选择自动重排时，查询及获授权的候选切片会发送至 ${selectedEndpoint.host}。`,
        okText: '确认保存',
        onOk: () => save.mutateAsync(next).then(() => undefined),
      });
      return;
    }
    save.mutate(next);
  };

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card title="知识库模型设置">
        <Alert
          style={{ marginBottom: 16 }}
          type="info"
          title="重排仅在单库检索选择「自动」时执行。"
          description="分词由部署配置管理。"
          showIcon
        />
        {queryError && (
          <ErrorState
            error={queryError}
            onRetry={() => {
              void endpoints.refetch();
              void credentials.refetch();
              void policy.refetch();
            }}
          />
        )}
        {selectedEndpoint?.category === 'external' && !externalGranted && (
          <Alert
            style={{ marginBottom: 16 }}
            type="warning"
            showIcon
            title={
              <span>
                当前端点版本尚未授权重排。<Link to={`/s/${spaceId}/models`}>前往空间外发设置</Link>
              </span>
            }
          />
        )}
        {dirty && expectedVersion !== null && expectedVersion !== current.version && (
          <Alert
            style={{ marginBottom: 16 }}
            type="warning"
            showIcon
            title="其他人已修改此设置。"
            action={
              <Button size="small" onClick={() => setDirty(false)}>
                加载最新设置
              </Button>
            }
          />
        )}
        <Form<RerankForm>
          form={form}
          layout="vertical"
          onValuesChange={(changed: Partial<RerankForm>) => {
            if ('endpointId' in changed) form.setFieldValue('credentialId', undefined);
            setDirty(true);
          }}
          onFinish={(values) => submit(values)}
        >
          <Form.Item name="enabled" label="允许自动重排" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Space wrap size={16}>
            <Form.Item name="endpointId" label="重排端点">
              <Select
                style={{ width: 260 }}
                loading={endpoints.isLoading}
                options={availableEndpoints.map((item) => ({ value: item.id, label: item.name }))}
              />
            </Form.Item>
            <Form.Item name="credentialId" label="端点凭证">
              <Select
                style={{ width: 220 }}
                disabled={!selectedEndpoint}
                loading={credentials.isLoading}
                options={availableCredentials.map((item) => ({ value: item.id, label: item.name }))}
              />
            </Form.Item>
            <Form.Item name="modelId" label="模型 ID">
              <Input maxLength={200} placeholder="供应商配置的重排模型" />
            </Form.Item>
          </Space>
          <Space wrap size={16}>
            <Form.Item name="candidateLimit" label="候选上限" rules={[{ required: true }]}>
              <InputNumber min={1} max={50} precision={0} />
            </Form.Item>
            <Form.Item name="maxChars" label="每条候选字符上限" rules={[{ required: true }]}>
              <InputNumber min={64} max={1200} precision={0} />
            </Form.Item>
            <Form.Item name="timeoutMs" label="重排超时（毫秒）" rules={[{ required: true }]}>
              <InputNumber min={500} max={10000} precision={0} />
            </Form.Item>
          </Space>
          <Space wrap>
            <Button
              type="primary"
              htmlType="submit"
              loading={save.isPending}
              disabled={expectedVersion == null}
            >
              保存重排设置
            </Button>
            {current.rerank.binding && (
              <Button
                loading={unbinding}
                disabled={save.isPending || expectedVersion == null}
                onClick={() => {
                  setUnbinding(true);
                  save.mutate(
                    {
                      enabled: false,
                      binding: null,
                      candidate_limit: current.rerank.candidate_limit,
                      max_chars_per_candidate: current.rerank.max_chars_per_candidate,
                      timeout_ms: current.rerank.timeout_ms,
                    },
                    { onSettled: () => setUnbinding(false) },
                  );
                }}
              >
                关闭并解除绑定
              </Button>
            )}
            {dirty && <Tag color="warning">有未保存修改</Tag>}
          </Space>
        </Form>
      </Card>
      {caps?.features.embedding_rebuild === true && (
        <KbEmbeddingSettings spaceId={spaceId} kbId={kbId} />
      )}
      {caps?.features.graph_projection === true && <KbGraphSettings spaceId={spaceId} kbId={kbId} />}
    </Space>
  );
}
