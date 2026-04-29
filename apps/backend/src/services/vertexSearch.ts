import { SearchServiceClient, protos } from "@google-cloud/discoveryengine";
import { CourseId } from "../config/courses.js";
import { env } from "../config/env.js";
import type { RetrievedChunk } from "./retrieval.js";

type StructLike = {
  fields?: Record<string, unknown> | null;
};

const searchClient = new SearchServiceClient({
  apiEndpoint:
    env.vertexSearchLocation === "global"
      ? "discoveryengine.googleapis.com"
      : `${env.vertexSearchLocation}-discoveryengine.googleapis.com`
});

function valueToPlain(value: unknown): unknown {
  if (!value || typeof value !== "object") {
    return value;
  }

  const typedValue = value as {
    stringValue?: string;
    numberValue?: number;
    boolValue?: boolean;
    nullValue?: unknown;
    listValue?: { values?: unknown[] };
    structValue?: StructLike;
  };

  if (typedValue.stringValue !== undefined) {
    return typedValue.stringValue;
  }

  if (typedValue.numberValue !== undefined) {
    return typedValue.numberValue;
  }

  if (typedValue.boolValue !== undefined) {
    return typedValue.boolValue;
  }

  if (typedValue.nullValue !== undefined) {
    return null;
  }

  if (typedValue.listValue?.values) {
    return typedValue.listValue.values.map(valueToPlain);
  }

  if (typedValue.structValue) {
    return structToPlain(typedValue.structValue);
  }

  return value;
}

function structToPlain(struct: StructLike | null | undefined): Record<string, unknown> {
  const plain: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(struct?.fields ?? {})) {
    plain[key] = valueToPlain(value);
  }

  return plain;
}

function stringField(data: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }

  return undefined;
}

function numberField(data: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }

    if (typeof value === "string") {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return undefined;
}

function servingConfigForCourse(courseId: CourseId): string | undefined {
  const dataStore = env.vertexSearchDataStores[courseId];

  if (!dataStore) {
    return undefined;
  }

  return [
    `projects/${env.googleCloudProject}`,
    `locations/${env.vertexSearchLocation}`,
    `collections/${env.vertexSearchCollection}`,
    `dataStores/${dataStore}`,
    `servingConfigs/${env.vertexSearchServingConfig}`
  ].join("/");
}

function resultToChunk(
  result: protos.google.cloud.discoveryengine.v1.SearchResponse.ISearchResult,
  index: number
): RetrievedChunk | undefined {
  const chunk = result.chunk;
  const document = result.document;
  const chunkData = structToPlain(chunk?.derivedStructData);
  const documentData = {
    ...structToPlain(document?.structData),
    ...structToPlain(document?.derivedStructData),
    ...structToPlain(chunk?.documentMetadata?.structData)
  };

  const text =
    chunk?.content ||
    stringField(documentData, ["text", "content", "body", "snippet", "pageContent"]) ||
    stringField(chunkData, ["text", "content", "snippet"]);

  if (!text) {
    return undefined;
  }

  const fileName =
    chunk?.documentMetadata?.title ||
    stringField(documentData, ["fileName", "filename", "title", "name"]) ||
    document?.id ||
    result.id ||
    "Vertex AI Search result";
  const chunkIndex =
    numberField({ ...documentData, ...chunkData }, ["chunkIndex", "chunk_index", "pageNumber", "page"]) ?? index;
  const rankSignals = result.rankSignals;
  const semanticScore = rankSignals?.semanticSimilarityScore ?? undefined;
  const keywordScore = rankSignals?.keywordSimilarityScore ?? undefined;
  const relevanceScore = chunk?.relevanceScore ?? rankSignals?.relevanceScore ?? undefined;

  return {
    id: chunk?.id || document?.id || result.id || `vertex-search-${index}`,
    text,
    fileName,
    chunkIndex,
    vectorScore: semanticScore,
    lexicalScore: keywordScore,
    hybridScore: relevanceScore
  };
}

export async function retrieveVertexSearchChunks(
  courseId: CourseId,
  query: string
): Promise<RetrievedChunk[] | undefined> {
  const servingConfig = servingConfigForCourse(courseId);

  if (!servingConfig) {
    return undefined;
  }

  const [results] = await searchClient.search({
    servingConfig,
    query,
    pageSize: env.retrievalLimit,
    languageCode: "ko",
    rankingExpression: env.vertexSearchRankingExpression,
    rankingExpressionBackend: "RANK_BY_FORMULA",
    contentSearchSpec: {
      snippetSpec: {
        returnSnippet: true,
        maxSnippetCount: 1
      },
      searchResultMode: "CHUNKS"
    }
  });

  return results
    .map((result, index) => resultToChunk(result, index))
    .filter((chunk): chunk is RetrievedChunk => Boolean(chunk));
}
