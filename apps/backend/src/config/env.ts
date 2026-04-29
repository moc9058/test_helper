import "dotenv/config";
import { CourseId } from "./courses.js";

function parseCourseDataStores(value: string | undefined): Partial<Record<CourseId, string>> {
  if (!value) {
    return {};
  }

  try {
    return JSON.parse(value) as Partial<Record<CourseId, string>>;
  } catch {
    return {};
  }
}

export const env = {
  port: Number(process.env.PORT ?? 8080),
  googleCloudProject: process.env.GOOGLE_CLOUD_PROJECT ?? "academic-credit-bank",
  vertexLocation: process.env.VERTEX_LOCATION ?? "us-central1",
  embeddingModel: process.env.EMBEDDING_MODEL ?? "gemini-embedding-2",
  defaultVectorDimension: Number(process.env.DEFAULT_VECTOR_DIMENSION ?? 768),
  chatModel: process.env.CHAT_MODEL ?? "gemini-3-pro-preview",
  queryRewriteModel: process.env.QUERY_REWRITE_MODEL ?? "gemini-3-flash-preview",
  corsOrigin: process.env.CORS_ORIGIN ?? "*",
  chunksCollection: process.env.FIRESTORE_CHUNKS_COLLECTION ?? "pdfChunks",
  chunkSize: Number(process.env.CHUNK_SIZE ?? 3200),
  chunkOverlap: Number(process.env.CHUNK_OVERLAP ?? 500),
  retrievalBackend: process.env.RETRIEVAL_BACKEND ?? "firestore",
  retrievalLimit: Number(process.env.RETRIEVAL_LIMIT ?? 8),
  hybridVectorLimit: Number(process.env.HYBRID_VECTOR_LIMIT ?? 24),
  hybridLexicalLimit: Number(process.env.HYBRID_LEXICAL_LIMIT ?? 200),
  hybridVectorWeight: Number(process.env.HYBRID_VECTOR_WEIGHT ?? 0.7),
  hybridLexicalWeight: Number(process.env.HYBRID_LEXICAL_WEIGHT ?? 0.3),
  bm25K1: Number(process.env.BM25_K1 ?? 1.2),
  bm25B: Number(process.env.BM25_B ?? 0.75),
  vertexSearchLocation: process.env.VERTEX_SEARCH_LOCATION ?? "global",
  vertexSearchCollection: process.env.VERTEX_SEARCH_COLLECTION ?? "default_collection",
  vertexSearchServingConfig: process.env.VERTEX_SEARCH_SERVING_CONFIG ?? "default_serving_config",
  vertexSearchDataStores: parseCourseDataStores(process.env.VERTEX_SEARCH_DATA_STORES),
  vertexSearchRankingExpression:
    process.env.VERTEX_SEARCH_RANKING_EXPRESSION ??
    "0.7 * rr(semantic_similarity_score, 16) + 0.3 * rr(keyword_similarity_score, 16)",
  embeddingMaxRetries: Number(process.env.EMBEDDING_MAX_RETRIES ?? 6),
  embeddingRetryBaseDelayMs: Number(process.env.EMBEDDING_RETRY_BASE_DELAY_MS ?? 2000),
  embeddingRequestDelayMs: Number(process.env.EMBEDDING_REQUEST_DELAY_MS ?? 500)
};
