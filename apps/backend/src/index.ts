import cors from "@fastify/cors";
import Fastify from "fastify";
import { courseOptions } from "./config/courses.js";
import { env } from "./config/env.js";
import { chatRoutes } from "./routes/chat.js";
import { ingestRoutes } from "./routes/ingest.js";

const app = Fastify({
  logger: true
});

await app.register(cors, {
  origin: env.corsOrigin === "*" ? true : env.corsOrigin
});

app.get("/health", async () => ({ ok: true }));
app.get("/api/courses", async () => ({ courses: courseOptions }));

await app.register(chatRoutes);
await app.register(ingestRoutes);

await app.listen({
  port: env.port,
  host: "0.0.0.0"
});
