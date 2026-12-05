import { useInfiniteQuery } from '@tanstack/react-query';
import { Button, Drawer, Form, Input, Skeleton, Space } from 'antd';
import { useState } from 'react';
import { api } from '@/api';
import { ErrorState, StatusTag } from '@/components';
import type { GraphQueryEvidence } from '@/api/types';
import { GraphEvidenceTable } from './GraphEvidenceTable';

export function GraphEvidenceBrowser({
  spaceId,
  kbId,
  docId,
  relationId,
  entityName,
}: {
  spaceId: string;
  kbId: string;
  docId?: string;
  relationId?: string;
  entityName?: string;
}) {
  const [filter, setFilter] = useState('');
  const entity = entityName ?? filter;
  const [selected, setSelected] = useState<GraphQueryEvidence | null>(null);
  const evidence = useInfiniteQuery({
    queryKey: [
      'spaces',
      spaceId,
      'kb',
      kbId,
      'graph',
      'evidence',
      docId ?? '',
      entity,
      relationId ?? '',
    ],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) =>
      api.graphApi.evidence(
        spaceId,
        kbId,
        { cursor: pageParam, page_size: 25, entity: entity || undefined, relation_id: relationId },
        docId,
      ),
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
  const first = evidence.data?.pages[0];
  const items = evidence.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <Space orientation="vertical" style={{ width: '100%' }}>
      {!docId && !relationId && !entityName && (
        <Form<{ entity?: string }>
          layout="inline"
          onFinish={({ entity: value }) => setFilter(value?.trim() ?? '')}
        >
          <Form.Item name="entity" label="按实体筛选">
            <Input allowClear maxLength={256} placeholder="实体名称" />
          </Form.Item>
          <Button htmlType="submit">筛选</Button>
        </Form>
      )}
      {first?.graph_status && (
        <Space>
          <span>图谱抽取状态</span>
          <StatusTag kind="graph" value={first.graph_status} />
          <Button size="small" onClick={() => void evidence.refetch()}>
            刷新
          </Button>
        </Space>
      )}
      {evidence.isPending && <Skeleton active />}
      {evidence.isError && (
        <ErrorState error={evidence.error} onRetry={() => void evidence.refetch()} />
      )}
      {evidence.isSuccess && (
        <GraphEvidenceTable
          spaceId={spaceId}
          kbId={kbId}
          items={items}
          onRelation={relationId ? undefined : setSelected}
        />
      )}
      {evidence.hasNextPage && (
        <Button onClick={() => void evidence.fetchNextPage()} loading={evidence.isFetchingNextPage}>
          加载更多
        </Button>
      )}
      {selected && (
        <Drawer
          open
          size="large"
          title={`${selected.subject} · ${selected.relation} · ${selected.object}`}
          onClose={() => setSelected(null)}
        >
          <GraphEvidenceBrowser
            key={selected.relation_id}
            spaceId={spaceId}
            kbId={kbId}
            relationId={selected.relation_id}
          />
        </Drawer>
      )}
    </Space>
  );
}
