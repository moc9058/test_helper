import { FastifyInstance } from "fastify";
import { isCourseId } from "../config/courses.js";
import { ingestCourse } from "../services/ingest.js";

export async function ingestRoutes(app: FastifyInstance) {
  app.post("/api/ingest/:courseId", async (request, reply) => {
    const { courseId } = request.params as { courseId: string };

    if (!isCourseId(courseId)) {
      return reply.status(400).send({ error: "Invalid courseId." });
    }

    const result = await ingestCourse(courseId);
    return result;
  });
}
