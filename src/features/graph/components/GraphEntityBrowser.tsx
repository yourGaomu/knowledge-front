import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Drawer, Form, Input, List, Skeleton, Space, Tag, Typography } from 'antd';
import { useState } from 'react';
import { api } from '@/api';
import { ErrorState } from '@/components';
import { GraphEvidenceBrowser } from './GraphEvidenceBrowser';

export function GraphEntityBrowser({ spaceId, kbId }: { spaceId: string; kbId: string }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const entities = useInfiniteQuery({
    queryKey: ['spaces', spaceId, 'kb', kbId, 'graph', 'entity-names', query],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.graphApi.entityNames(spaceId, kbId, { cursor: pageParam, q: query, page_size: 25 }),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
  return (
    <Space orientation="vertical" style={{ width: '100%' }}>
      <Form<{ name?: string }>
        layout="inline"
        onFinish={({ name }) => setQuery(name?.trim() ?? '')}
      >
          <Form.Item name="name" label="实体名称或别名">
          <Input allowClear maxLength={256} />
        </Form.Item>
        <Button htmlType="submit">筛选</Button>
      </Form>
      {entities.isPending && <Skeleton active />}
      {entities.isError && (
        <ErrorState error={entities.error} onRetry={() => void entities.refetch()} />
      )}
      {entities.isSuccess && (
        <List
          rowKey="id"
          dataSource={entities.data.pages.flatMap((page) => page.items)}
          locale={{ emptyText: '未找到有当前来源支持的实体' }}
          renderItem={(item) => (
            <List.Item>
              <Space wrap>
                <Button type="link" onClick={() => setSelected(item.name)}>
                  {item.name}
                </Button>
                {item.aliases.map((alias) => (
                  <Tag key={alias}>{alias}</Tag>
                ))}
                {item.aliases_truncated && (
                  <Typography.Text type="secondary">别名较多，当前仅显示前 32 项</Typography.Text>
                )}
              </Space>
            </List.Item>
          )}
        />
      )}
      {entities.hasNextPage && (
        <Button onClick={() => void entities.fetchNextPage()} loading={entities.isFetchingNextPage}>
          加载更多
        </Button>
      )}
      {selected && (
        <Drawer open size="large" title={selected} onClose={() => setSelected('')}>
          <GraphEvidenceBrowser
            key={selected}
            spaceId={spaceId}
            kbId={kbId}
            entityName={selected}
          />
        </Drawer>
      )}
    </Space>
  );
}
