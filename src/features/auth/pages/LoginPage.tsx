import { ArrowRightOutlined, LockOutlined, MailOutlined } from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Alert, App as AntdApp, Button, Card, Form, Input, Space, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { api, ApiError, qk } from '@/api';
import { useCapabilities } from '@/hooks/useCapabilities';
import { t } from '@/locales/zh-CN';
import { useSessionStore } from '@/stores/session';
import { safeRedirect } from '@/utils/safeRedirect';

interface LoginFormValues {
  email: string;
  password: string;
}

export default function LoginPage() {
  const [form] = Form.useForm<LoginFormValues>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { message } = AntdApp.useApp();
  const setSession = useSessionStore((s) => s.setSession);
  const { data: caps } = useCapabilities();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = setTimeout(() => setCooldownSec((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldownSec]);

  const handleSubmit = async (values: LoginFormValues) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const me = await api.authApi.login(values);
      queryClient.setQueryData(qk.me, me);
      setSession(me);
      message.success('登录成功，正在进入工作台');
      const target = safeRedirect(searchParams.get('redirect'), '/workspace');
      navigate(target, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
        if (err.status === 429 && err.retryAfterMs) {
          setCooldownSec(Math.ceil(err.retryAfterMs / 1000));
        }
      } else {
        setErrorMsg('登录失败，请稍后重试');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const showPasswordReset = Boolean(caps?.features.password_reset);

  return (
    <Card styles={{ body: { padding: 0 } }}>
      <div className="mk-os-titlebar">
        <span>AUTH.SESSION • CONSOLE LOGIN</span>
        <span className="mk-os-titlebar-stripes" />
        <span>■</span>
      </div>

      <div style={{ padding: '24px 26px' }}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div>
            <Typography.Title level={4} style={{ margin: '0 0 4px', fontWeight: 600 }}>
              欢迎回到管理控制台
            </Typography.Title>
            <Typography.Text type="secondary" style={{ fontSize: 13.5 }}>
              使用企业受邀邮箱登录后进入所属知识工作空间
            </Typography.Text>
          </div>

          {errorMsg && <Alert type="error" showIcon title={errorMsg} />}

          <Form form={form} layout="vertical" size="large" onFinish={(v) => void handleSubmit(v)}>
            <Form.Item
              name="email"
              label="工作邮箱"
              rules={[
                { required: true, message: '请输入工作邮箱' },
                { type: 'email', message: '邮箱格式不正确' },
              ]}
            >
              <Input prefix={<MailOutlined />} placeholder="name@company.com" autoComplete="email" />
            </Form.Item>

            <Form.Item
              name="password"
              label="密码"
              rules={[{ required: true, message: '请输入密码' }]}
              style={{ marginBottom: 18 }}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder="请输入密码"
                autoComplete="current-password"
              />
            </Form.Item>

            <Form.Item style={{ marginBottom: 4 }}>
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={submitting}
                disabled={cooldownSec > 0}
                icon={<ArrowRightOutlined />}
                iconPlacement="end"
                style={{ height: 42, fontWeight: 600 }}
              >
                {cooldownSec > 0 ? `请 ${cooldownSec} 秒后重试` : '登录控制台'}
              </Button>
            </Form.Item>
          </Form>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              {t.auth.noPublicRegister}
            </Typography.Text>
            {showPasswordReset && (
              <Link to="/forgot-password" style={{ fontSize: 13, fontWeight: 500 }}>
                忘记密码？
              </Link>
            )}
          </div>
        </Space>
      </div>
    </Card>
  );
}
