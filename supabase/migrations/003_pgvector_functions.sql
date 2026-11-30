-- ============================================================================
-- ARC Platform — pgvector Similarity Search Function
-- ============================================================================

CREATE OR REPLACE FUNCTION public.match_document_chunks(
  p_workspace_id UUID,
  p_knowledge_base_id UUID,
  p_query_embedding vector(768),
  p_match_count INTEGER DEFAULT 5,
  p_min_similarity DOUBLE PRECISION DEFAULT 0.25
)
RETURNS TABLE (
  id UUID,
  knowledge_file_id UUID,
  chunk_index INTEGER,
  content TEXT,
  metadata JSONB,
  similarity DOUBLE PRECISION
)
LANGUAGE SQL
STABLE
AS $$
  SELECT
    dc.id,
    dc.knowledge_file_id,
    dc.chunk_index,
    dc.content,
    dc.metadata,
    1 - (dc.embedding <=> p_query_embedding) AS similarity
  FROM public.document_chunks dc
  WHERE dc.workspace_id = p_workspace_id
    AND dc.knowledge_base_id = p_knowledge_base_id
    AND dc.embedding IS NOT NULL
    AND 1 - (dc.embedding <=> p_query_embedding) >= p_min_similarity
  ORDER BY dc.embedding <=> p_query_embedding
  LIMIT p_match_count;
$$;
