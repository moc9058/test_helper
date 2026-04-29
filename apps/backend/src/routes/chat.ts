import { FastifyInstance } from "fastify";
import { z } from "zod";
import { isChatModelId } from "../config/chatModels.js";
import { isCourseId } from "../config/courses.js";
import { env } from "../config/env.js";
import { isFirestoreVectorDimension } from "../config/vectorDimensions.js";
import { answerFromContext } from "../services/llm.js";
import { rewriteQuery } from "../services/queryRewrite.js";
import { retrieveCourseChunks } from "../services/retrieval.js";

const chatSchema = z.object({
  courseId: z.string(),
  message: z.string().min(1),
  vectorDimension: z.number().optional(),
  chatModel: z.string().optional()
});

function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  return "Unknown backend error.";
}

export async function chatRoutes(app: FastifyInstance) {
  app.post("/api/chat", async (request, reply) => {
    const parsed = chatSchema.safeParse(request.body);

    const vectorDimension = parsed.success
      ? (parsed.data.vectorDimension ?? env.defaultVectorDimension)
      : env.defaultVectorDimension;
    const chatModel = parsed.success ? (parsed.data.chatModel ?? env.chatModel) : env.chatModel;

    if (
      !parsed.success ||
      !isCourseId(parsed.data.courseId) ||
      !isFirestoreVectorDimension(vectorDimension) ||
      !isChatModelId(chatModel)
    ) {
      return reply.status(400).send({ error: "Invalid courseId, message, vector dimension, or model." });
    }

    try {
      const rewrittenQuery = await rewriteQuery(parsed.data.courseId, parsed.data.message);
      const chunks = await retrieveCourseChunks(
        parsed.data.courseId,
        parsed.data.message,
        rewrittenQuery,
        vectorDimension
      );
      const answer = await answerFromContext(
        parsed.data.courseId,
        parsed.data.message,
        chunks,
        chatModel
      );

      return {
        answer,
        rewrittenQuery,
        vectorDimension,
        chatModel,
        sources: chunks.map((chunk) => ({
          fileName: chunk.fileName,
          chunkIndex: chunk.chunkIndex,
          snippet: chunk.text.slice(0, 280),
          distance: chunk.distance,
          vectorScore: chunk.vectorScore,
          lexicalScore: chunk.lexicalScore,
          hybridScore: chunk.hybridScore
        }))
      };
    } catch (error) {
      request.log.error(error);
      return reply.status(502).send({
        error: "Course assistant dependency failed.",
        detail: errorMessage(error)
      });
    }
  });
}
