import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tabs,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import dayjs from 'dayjs';
import { useState } from 'react';
import { api, ApiError, qk } from '@/api';
import type { ApiToken, ApiTokenSecret } from '@/api/types';
import { ConfirmDangerModal, EmptyState, ErrorState, PageHeader, SecretRevealModal } from '@/components';
import { useUrlState } from '@/hooks/useUrlState';
import { useSessionStore } from '@/stores/session';

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const { message } = AntdApp.useApp();
  const user = useSessionStore((s) => s.user);
  const memberships = useSessionStore((s) => s.memberships);

  const [tab, setTab] = useUrlState('tab', 'profile');
  const [pwdForm] = Form.useForm();
  const [tokenForm] = Form.useForm<{ name: string; expires_in_days: number }>();
  const [createTokenOpen, setCreateTokenOpen] = useState(false);
  const [creatingToken, setCreatingToken] = useState(false);
  const [revokingToken, setRevokingToken] = useState<ApiToken | null>(null);
  const [revealedToken, setRevealedToken] = useState<ApiTokenSecret | null>(null);

  const apiTokensQuery = useQuery({
    queryKey: qk.myApiTokens,
    queryFn: () => api.authApi.listApiTokens(),
    enabled: tab === 'tokens',
  });

  const updateProfileMutation = useMutation({
    mutationFn: (vals: { display_name: string }) => api.authApi.updateProfile(vals),
    onSuccess: () => {
      message.success('个人资料已更新');
      void queryClient.invalidateQueries({ queryKey: qk.me });
    },
    onError: (err) => message.error(err instanceof Error ? err.message : '更新失败'),
  });

  const changePwdMutation = useMutation({
    mutationFn: (vals: { current_password: string; new_password: string }) =>
      api.authApi.changePassword(vals),
    onSuccess: () => {
      message.success('密码已修改');
      pwdForm.resetFields();
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code === 'invalid_credentials') {
        pwdForm.setFields([{ name: 'current_password', errors: ['当前密码不正确'] }]);
      } else {
        message.error(err instanceof Error ? err.message : '修改失败');
      }
    },
  });

  const submitCreateToken = async (values: { name: string; expires_in_days: number | null }) => {
    // 1. 将一次性密钥只保存在当前组件 state，不放入 React Query mutation cache。
    setCreatingToken(true);
    try {
      const result = await api.authApi.createApiToken(values);
      tokenForm.resetFields();
      setCreateTokenOpen(false);
      setRevealedToken(result);
      await queryClient.invalidateQueries({ queryKey: qk.myApiTokens });
      message.success('管理 API Token 已创建');
    } catch (err) {
      message.error(err instanceof Error ? err.message : '创建 Token 失败');
    } finally {
      setCreatingToken(false);
    }
  };

  const revokeTokenMutation = useMutation({
    mutationFn: (id: string) => api.authApi.revokeApiToken(id),
    onSuccess: async () => {
      setRevokingToken(null);
      message.success('API Token 已撤销');
      await queryClient.invalidateQueries({ queryKey: qk.myApiTokens });
    },
    onError: (err) => message.error(err instanceof Error ? err.message : '撤销 Token 失败'),
  });

  const tokenColumns: ColumnsType<ApiToken> = [
    {
      title: '名称 / 前缀',
      key: 'name',
      render: (_, token) => (
        <Space direction="vertical" size={2}>
          <Typography.Text strong>{token.name}</Typography.Text>
          <Typography.Text code>{token.prefix}…</Typography.Text>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (status: ApiToken['status']) => (
        <Tag color={status === 'active' ? 'success' : status === 'expired' ? 'warning' : 'default'}>
          {status === 'active' ? '有效' : status === 'expired' ? '已过期' : '已撤销'}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'created_at',
      width: 180,
      render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '过期时间',
      dataIndex: 'expires_at',
      width: 180,
      render: (value: string | null) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '永不过期'),
    },
    {
      title: '最近使用',
      dataIndex: 'last_used_at',
      width: 180,
      render: (value: string | null | undefined) => (value ? dayjs(value).format('YYYY-MM-DD HH:mm') : '从未使用'),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_, token) =>
        token.status === 'active' ? (
          <Button type="link" danger onClick={() => setRevokingToken(token)}>
            撤销
          </Button>
        ) : null,
    },
  ];

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <PageHeader
        title="个人中心"
        subtitle="管理个人资料、登录密码和自动化 REST API Token；邮箱及平台角色由管理员管理。"
      />
      <Card>
        <Tabs
          activeKey={tab === 'password' || tab === 'tokens' ? tab : 'profile'}
          onChange={(key) => setTab(key)}
          items={[
            {
              key: 'profile',
              label: '个人资料',
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  <Descriptions bordered size="small" column={2}>
                    <Descriptions.Item label="工作邮箱">{user?.email || '-'}</Descriptions.Item>
                    <Descriptions.Item label="平台角色">
                      {user?.platform_role === 'platform_admin' ? (
                        <Tag color="geekblue">平台管理员</Tag>
                      ) : (
                        '普通用户'
                      )}
                    </Descriptions.Item>
                    <Descriptions.Item label="账号状态">
                      <Tag color={user?.status === 'active' ? 'success' : 'default'}>
                        {user?.status === 'active' ? '正常' : (user?.status ?? '-')}
                      </Tag>
                    </Descriptions.Item>
                    <Descriptions.Item label="所属空间" span={2}>
                      {memberships.length > 0 ? (
                        <Space wrap>
                          {memberships.map((m) => (
                            <Tag key={m.space.id} color="blue">
                              {m.space.name}（{m.role}）
                            </Tag>
                          ))}
                        </Space>
                      ) : (
                        '暂未加入任何工作空间'
                      )}
                    </Descriptions.Item>
                  </Descriptions>
                  <Form
                    key={user?.display_name}
                    layout="vertical"
                    style={{ maxWidth: 400 }}
                    initialValues={{ display_name: user?.display_name }}
                    onFinish={(values: { display_name: string }) =>
                      updateProfileMutation.mutate({ display_name: values.display_name.trim() })
                    }
                  >
                    <Form.Item
                      name="display_name"
                      label="显示名称"
                      rules={[
                        { required: true, message: '请输入显示名称' },
                        { max: 120, message: '显示名称不能超过 120 个字符' },
                      ]}
                    >
                      <Input maxLength={120} />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" loading={updateProfileMutation.isPending}>
                      保存资料
                    </Button>
                  </Form>
                </Space>
              ),
            },
            {
              key: 'password',
              label: '修改密码',
              children: (
                <Space direction="vertical" size={12} style={{ width: '100%' }}>
                  <Alert
                    type="info"
                    showIcon
                    title="修改密码后，其他已登录设备会退出；当前设备保持登录。新密码至少 10 位，并需符合安全策略。"
                  />
                  <Form
                    form={pwdForm}
                    layout="vertical"
                    style={{ maxWidth: 400 }}
                    onFinish={(values: { current_password: string; new_password: string }) =>
                      changePwdMutation.mutate(values)
                    }
                  >
                    <Form.Item
                      name="current_password"
                      label="当前密码"
                      rules={[{ required: true, message: '请输入当前密码' }]}
                    >
                      <Input.Password autoComplete="current-password" />
                    </Form.Item>
                    <Form.Item
                      name="new_password"
                      label="新密码"
                      rules={[
                        { required: true, message: '请输入新密码' },
                        { min: 10, message: '至少 10 位字符' },
                        { max: 72, message: '密码不能超过 72 字节' },
                      ]}
                    >
                      <Input.Password autoComplete="new-password" />
                    </Form.Item>
                    <Form.Item
                      name="confirm"
                      label="确认新密码"
                      dependencies={['new_password']}
                      rules={[
                        { required: true, message: '请再次输入新密码' },
                        ({ getFieldValue }) => ({
                          validator(_, value) {
                            if (!value || getFieldValue('new_password') === value) return Promise.resolve();
                            return Promise.reject(new Error('两次输入不一致'));
                          },
                        }),
                      ]}
                    >
                      <Input.Password autoComplete="new-password" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" loading={changePwdMutation.isPending}>
                      修改密码
                    </Button>
                  </Form>
                </Space>
              ),
            },
            {
              key: 'tokens',
              label: '管理 API Token',
              children: (
                <Space direction="vertical" size={16} style={{ width: '100%' }}>
                  <Alert
                    type="info"
                    showIcon
                    title="供自动化脚本调用管理 REST API。Token 权限始终跟随你的当前账号与空间授权；不能用于 MCP 查询。"
                    description="完整密钥仅在创建时显示一次。请安全保存；撤销后立即失效。MCP 客户端请前往对应空间的「MCP 访问」配置。"
                  />
                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button type="primary" onClick={() => {
                      tokenForm.setFieldsValue({ name: '', expires_in_days: 90 });
                      setCreateTokenOpen(true);
                    }}>
                      创建 API Token
                    </Button>
                  </div>
                  {apiTokensQuery.isError ? (
                    <ErrorState error={apiTokensQuery.error} onRetry={() => void apiTokensQuery.refetch()} />
                  ) : (
                    <Table<ApiToken>
                      rowKey="id"
                      size="small"
                      loading={apiTokensQuery.isLoading}
                      dataSource={apiTokensQuery.data ?? []}
                      columns={tokenColumns}
                      pagination={false}
                      locale={{ emptyText: <EmptyState description="尚未创建管理 API Token" /> }}
                      scroll={{ x: 900 }}
                    />
                  )}
                </Space>
              ),
            },
          ]}
        />
      </Card>
      <Modal
        open={createTokenOpen}
        title="创建个人管理 API Token"
        okText="创建并显示密钥"
        cancelText="取消"
        confirmLoading={creatingToken}
        onCancel={() => setCreateTokenOpen(false)}
        onOk={() => tokenForm.submit()}
        destroyOnHidden
      >
        <Form
          form={tokenForm}
          layout="vertical"
          initialValues={{ expires_in_days: 90 }}
          onFinish={(values: { name: string; expires_in_days: number }) =>
            void submitCreateToken({
              name: values.name,
              expires_in_days: values.expires_in_days === 0 ? null : values.expires_in_days,
            })
          }
        >
          <Form.Item
            name="name"
            label="Token 名称"
            rules={[{ required: true, message: '请输入便于识别的名称' }, { max: 80, message: '最多 80 个字符' }]}
          >
            <Input maxLength={80} placeholder="例如：生产环境自动同步脚本" />
          </Form.Item>
          <Form.Item name="expires_in_days" label="有效期" rules={[{ required: true }]}>
            <Select
              options={[
                { value: 30, label: '30 天' },
                { value: 90, label: '90 天' },
                { value: 365, label: '365 天' },
                { value: 0, label: '永不过期' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>
      <ConfirmDangerModal
        open={Boolean(revokingToken)}
        title="撤销管理 API Token"
        description={revokingToken ? `撤销后，使用「${revokingToken.name}」的 REST API 请求将立即失效，且不可恢复。` : ''}
        confirmText="确认撤销"
        loading={revokeTokenMutation.isPending}
        onConfirm={async () => {
          if (revokingToken) await revokeTokenMutation.mutateAsync(revokingToken.id);
        }}
        onCancel={() => setRevokingToken(null)}
      />
      <SecretRevealModal
        open={Boolean(revealedToken)}
        title="管理 API Token（仅显示这一次）"
        warning="请立即复制并妥善保存。关闭弹窗后，无法再次查看完整密钥。"
        items={revealedToken ? [
          { label: 'Token 名称', value: revealedToken.token.name },
          { label: 'Authorization Bearer', value: revealedToken.secret },
        ] : []}
        snippet={revealedToken ? {
          title: 'REST API 请求头示例',
          language: 'text',
          content: `Authorization: Bearer ${revealedToken.secret}`,
        } : undefined}
        onClose={() => setRevealedToken(null)}
      />
    </Space>
  );
}
