import { describe, expect, it } from 'vitest';
import { getSearchAvailability, normalizeSearchChannels } from './searchAvailability';

describe('搜索通道能力对齐', () => {
  it('向量能力不依赖重排或图谱是否开启', () => {
    const available = getSearchAvailability(
      [{ bm25: true, vector: true, graph: false }],
      { search: true, graph: false, rerank: false, metadataSchema: false },
      true,
    );

    expect(available).toMatchObject({ bm25: true, vector: true, graph: false, rerank: false });
  });

  it('多库检索只开放所有已选知识库共同支持的通道', () => {
    const available = getSearchAvailability(
      [
        { bm25: true, vector: true, graph: false },
        { bm25: true, vector: false, graph: false },
      ],
      { search: true, graph: false, rerank: false, metadataSchema: false },
      true,
    );

    expect(available).toMatchObject({ bm25: true, vector: false, graph: false });
  });

  it('切换到仅支持向量的知识库时不会留下无效 BM25 勾选', () => {
    const normalized = normalizeSearchChannels(
      { bm25: true, vector: false, graph: false },
      { bm25: false, vector: true, graph: false },
    );

    expect(normalized).toEqual({ bm25: false, vector: true, graph: false });
  });
});
