import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Drawer, Form, Input, List, Skeleton, Space } from 'antd';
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
        <Form.Item name="name" label="实体名称">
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
              <Button type="link" onClick={() => setSelected(item.name)}>
                {item.name}
              </Button>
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
