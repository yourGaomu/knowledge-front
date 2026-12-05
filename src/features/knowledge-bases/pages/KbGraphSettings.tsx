import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Alert, App, Button, Card, Form, Input, Select, Skeleton, Space } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, ApiError, qk } from '@/api';
import type { KbGraphSettings as Settings, KbGraphSettingsUpdate } from '@/api/types';
import { ErrorState } from '@/components';
import { useBeforeUnload } from '@/hooks/useBeforeUnload';

interface GraphForm {
  endpointId: string;
  credentialId: string;
  modelId: string;
}

export default function KbGraphSettings({ spaceId, kbId }: { spaceId: string; kbId: string }) {
  const settings = useQuery({
    queryKey: qk.graphSettings(spaceId, kbId),
    queryFn: () => api.graphApi.settings(spaceId, kbId),
  });

  return (
    <Card title="图谱抽取">
      {settings.isLoading && <Skeleton active />}
      {settings.isError && (
        <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />
      )}
      {settings.isSuccess && (
        <GraphEditor
          key={`${spaceId}/${kbId}/${settings.data.version}`}
          spaceId={spaceId}
          kbId={kbId}
          settings={settings.data}
        />
      )}
    </Card>
  );
}

function GraphEditor({
  spaceId,
  kbId,
  settings,
}: {
  spaceId: string;
  kbId: string;
  settings: Settings;
}) {
  const { message, modal } = App.useApp();
  const queryClient = useQueryClient();
  const [form] = Form.useForm<GraphForm>();
  const [dirty, setDirty] = useState(false);
  const endpointId = Form.useWatch('endpointId', form);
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
  const save = useMutation({
    mutationFn: (input: KbGraphSettingsUpdate) => api.graphApi.updateSettings(spaceId, kbId, input),
    onSuccess: (next) => {
      setDirty(false);
      queryClient.setQueryData(qk.graphSettings(spaceId, kbId), next);
      void queryClient.invalidateQueries({ queryKey: qk.credentials(spaceId) });
      void queryClient.invalidateQueries({ queryKey: qk.kb(spaceId, kbId) });
      message.success(next.enabled ? '已保存图谱抽取设置' : '已关闭图谱抽取');
    },
    onError: (err) => {
      message.error(err.message);
      if (err instanceof ApiError && err.code === 'stale_settings_version') {
        void queryClient.invalidateQueries({ queryKey: qk.graphSettings(spaceId, kbId) });
      }
    },
  });

  const choices =
    endpoints.data?.filter((item) => item.capabilities.includes('graph_extraction')) ?? [];
  const endpoint = choices.find((item) => item.id === endpointId);
  const allowed =
    endpoint &&
    (endpoint.category === 'internal' ||
      (policy.data?.external_enabled &&
        policy.data.grants.some(
          (grant) =>
            grant.endpoint_id === endpoint.id &&
            grant.endpoint_version === endpoint.version &&
            grant.capabilities.includes('graph_extraction'),
        )));
  const keys = endpoint
    ? (credentials.data?.filter(
        (item) =>
          item.status === 'active' &&
          item.endpoint_id === endpoint.id &&
          item.endpoint_version === endpoint.version,
      ) ?? [])
    : [];
  const error = endpoints.error ?? credentials.error ?? policy.error;
  const disable = () => {
    modal.confirm({
      title: '关闭图谱抽取？',
      content: '系统将解除模型绑定，并在后台清理该库的图谱证据。',
      okText: '关闭抽取',
      okButtonProps: { danger: true },
      onOk: () =>
        save
          .mutateAsync({
            enabled: false,
            binding: null,
            expected_settings_version: settings.version,
          })
          .then(() => undefined),
    });
  };

  return (
    <Space orientation="vertical" size={16} style={{ width: '100%' }}>
      <span>
        当前状态：{settings.enabled ? `已启用 · ${settings.binding?.model_id}` : '已关闭'}
      </span>
      {error ? (
        <ErrorState
          error={error}
          onRetry={() =>
            void Promise.all([endpoints.refetch(), credentials.refetch(), policy.refetch()])
          }
        />
      ) : endpoints.isLoading || credentials.isLoading || policy.isLoading ? (
        <Skeleton active />
      ) : (
        <Form<GraphForm>
          form={form}
          layout="vertical"
          initialValues={{
            endpointId: settings.binding?.endpoint_id,
            credentialId: settings.binding?.credential_id,
            modelId: settings.binding?.model_id,
          }}
          onValuesChange={(changed: Partial<GraphForm>) => {
            if ('endpointId' in changed) form.setFieldValue('credentialId', undefined);
            setDirty(true);
          }}
          onFinish={(values) => {
            const modelId = values.modelId.trim();
            if (
              !endpoint ||
              !allowed ||
              !modelId ||
              !keys.some((item) => item.id === values.credentialId)
            )
              return;
            const binding = {
              endpoint_id: endpoint.id,
              endpoint_version: endpoint.version,
              credential_id: values.credentialId,
              model_id: modelId,
            };
            modal.confirm({
              title: '启用并更新图谱抽取？',
              content: `系统会将该库已发布的有效切片正文发送给 ${endpoint.host} 抽取实体和关系。`,
              okText: '确认保存',
              onOk: () =>
                save
                  .mutateAsync({
                    enabled: true,
                    binding,
                    expected_settings_version: settings.version,
                  })
                  .then(() => undefined),
            });
          }}
        >
          {(choices.length === 0 || (endpoint && (!allowed || keys.length === 0))) && (
            <Alert
              type="info"
              showIcon
              title={
                <>
                  请配置图谱端点、匹配的空间凭证和外发授权。
                  <Link to={`/s/${spaceId}/models`}>空间模型与外发设置</Link>
                </>
              }
            />
          )}
          <Form.Item name="endpointId" label="图谱抽取端点" rules={[{ required: true }]}>
            <Select options={choices.map((item) => ({ label: item.name, value: item.id }))} />
          </Form.Item>
          <Form.Item name="credentialId" label="空间凭证" rules={[{ required: true }]}>
            <Select
              disabled={!endpoint}
              options={keys.map((item) => ({ label: item.name, value: item.id }))}
            />
          </Form.Item>
          <Form.Item name="modelId" label="模型 ID" rules={[{ required: true, whitespace: true }]}>
            <Input maxLength={200} />
          </Form.Item>
          <Button
            type="primary"
            htmlType="submit"
            loading={save.isPending}
            disabled={!allowed || keys.length === 0 || (settings.enabled && !dirty)}
          >
            保存并启用抽取
          </Button>
        </Form>
      )}
      {settings.enabled && (
        <Button danger onClick={disable} disabled={save.isPending}>
          关闭图谱抽取
        </Button>
      )}
    </Space>
  );
}
