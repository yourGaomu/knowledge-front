import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Descriptions,
  Form,
  Input,
  Space,
  Tabs,
  Tag,
} from 'antd';
import { api, ApiError, qk } from '@/api';
import { PageHeader } from '@/components';
import { useUrlState } from '@/hooks/useUrlState';
import { useSessionStore } from '@/stores/session';

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const { message } = AntdApp.useApp();
  const user = useSessionStore((s) => s.user);
  const memberships = useSessionStore((s) => s.memberships);

  const [tab, setTab] = useUrlState('tab', 'profile');
  const [pwdForm] = Form.useForm();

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

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <PageHeader
        title="个人中心"
        subtitle="维护个人显示名称和登录密码；邮箱及平台角色由管理员管理。"
      />
      <Card>
        <Tabs
          activeKey={tab === 'password' ? 'password' : 'profile'}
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
          ]}
        />
      </Card>
    </Space>
  );
}
