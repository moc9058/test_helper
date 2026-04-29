import { env } from "../config/env.js";
import { VectorDimension } from "../config/vectorDimensions.js";
import { genai } from "./google.js";

type EmbedContentResult = {
  embeddings?: Array<{
    values?: number[];
  }>;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isRetryableEmbeddingError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return (
    message.includes("429") ||
    message.includes("RESOURCE_EXHAUSTED") ||
    message.includes("Too Many Requests")
  );
}

export async function embedText(
  text: string,
  dimension: VectorDimension,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_DOCUMENT"
): Promise<number[]> {
  for (let attempt = 0; attempt <= env.embeddingMaxRetries; attempt += 1) {
    if (env.embeddingRequestDelayMs > 0) {
      await sleep(env.embeddingRequestDelayMs);
    }

    try {
      const response = (await genai.models.embedContent({
        model: env.embeddingModel,
        contents: text,
        config: {
          taskType,
          outputDimensionality: dimension
        }
      })) as EmbedContentResult;

      const values = response.embeddings?.[0]?.values;

      if (!values?.length) {
        throw new Error("Vertex AI did not return an embedding.");
      }

      return values;
    } catch (error) {
      if (!isRetryableEmbeddingError(error) || attempt >= env.embeddingMaxRetries) {
        throw error;
      }

      const delayMs = env.embeddingRetryBaseDelayMs * 2 ** attempt;
      await sleep(delayMs);
    }
  }

  throw new Error("Vertex AI did not return an embedding.");
}
