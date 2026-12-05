import { Button, Space, Table } from 'antd';
import { Link } from 'react-router';
import type { GraphQueryEvidence } from '@/api/types';
import { LocatorBadge } from '@/components';

export function GraphEvidenceTable({
  spaceId,
  kbId,
  items,
  onRelation,
}: {
  spaceId: string;
  kbId: string;
  items: GraphQueryEvidence[];
  onRelation?: (row: GraphQueryEvidence) => void;
}) {
  return (
    <Table<GraphQueryEvidence>
      dataSource={items}
      rowKey={(row) => `${row.relation_id}/${row.chunk_id}`}
      pagination={false}
      locale={{ emptyText: '未找到有当前来源支持的关系' }}
      columns={[
        { title: '起点', dataIndex: 'subject' },
        {
          title: '关系',
          dataIndex: 'relation',
          render: (name: string, row) =>
            onRelation ? (
              <Button type="link" onClick={() => onRelation(row)}>
                {name}
              </Button>
            ) : (
              name
            ),
        },
        { title: '终点', dataIndex: 'object' },
        { title: '证据', dataIndex: 'text' },
        {
          title: '来源文档',
          render: (_, row) => (
            <Space orientation="vertical" size={4}>
              <Link to={`/s/${spaceId}/kb/${kbId}/documents/${row.document_id}`}>
                {row.document_title}
              </Link>
              <LocatorBadge locator={row.locator} />
            </Space>
          ),
        },
      ]}
    />
  );
}
