/** 搜索页使用的知识库召回能力。 */
export interface SearchableKbChannels {
  bm25: boolean;
  vector: boolean;
  graph: boolean;
}

/** 当前管理 API 已装配的搜索能力。 */
export interface SearchFeatureAvailability {
  search: boolean;
  graph: boolean;
  rerank: boolean;
  metadataSchema: boolean;
}

/** 前端搜索勾选状态，仅包含后端实际支持的通道。 */
export interface SearchChannelSelection {
  bm25: boolean;
  vector: boolean;
  graph: boolean;
}

/**
 * 根据所选知识库的共同通道与实例能力计算当前请求可用的选项。
 * 一次多库检索要求每个库都支持本次启用的通道，须取交集而不是并集。
 */
export function getSearchAvailability(
  selectedKbs: readonly SearchableKbChannels[],
  features: SearchFeatureAvailability,
  selectionComplete: boolean,
) {
  const ready = selectionComplete && selectedKbs.length > 0;
  return {
    bm25: ready && selectedKbs.every((kb) => kb.bm25),
    vector: ready && features.search && selectedKbs.every((kb) => kb.vector),
    graph: ready && features.graph && selectedKbs.every((kb) => kb.graph),
    rerank: features.rerank,
    metadataFilters: features.metadataSchema,
  };
}

/**
 * 知识库切换后，移除当前不可用的勾选；若没有剩余通道则优先选择 BM25，随后向量。
 */
export function normalizeSearchChannels(
  selected: SearchChannelSelection,
  available: Pick<SearchChannelSelection, 'bm25' | 'vector' | 'graph'>,
): SearchChannelSelection {
  const next = {
    bm25: selected.bm25 && available.bm25,
    vector: selected.vector && available.vector,
    graph: selected.graph && available.graph,
  };

  if (!next.bm25 && !next.vector && !next.graph) {
    if (available.bm25) next.bm25 = true;
    else if (available.vector) next.vector = true;
    else if (available.graph) next.graph = true;
  }

  return next;
}
