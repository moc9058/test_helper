import { CourseId } from "../config/courses.js";
import { env } from "../config/env.js";
import { FirestoreVectorDimension, vectorFieldForDimension } from "../config/vectorDimensions.js";
import { embedText } from "./embeddings.js";
import { firestore } from "./google.js";
import { retrieveVertexSearchChunks } from "./vertexSearch.js";

export type RetrievedChunk = {
  id: string;
  text: string;
  fileName: string;
  chunkIndex: number;
  distance?: number;
  vectorScore?: number;
  lexicalScore?: number;
  hybridScore?: number;
};

type LexicalDocument = {
  chunk: RetrievedChunk;
  termCounts: Map<string, number>;
  length: number;
};

const stopWords = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "how",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "that",
  "the",
  "this",
  "to",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "with"
]);

function tokenize(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter((token) => token.length > 2 && !stopWords.has(token));
}

function buildLexicalDocument(chunk: RetrievedChunk): LexicalDocument {
  const terms = tokenize(chunk.text);
  const termCounts = new Map<string, number>();

  for (const term of terms) {
    termCounts.set(term, (termCounts.get(term) ?? 0) + 1);
  }

  return {
    chunk,
    termCounts,
    length: terms.length
  };
}

function scoreBm25Documents(queryTerms: string[], documents: LexicalDocument[]): Map<string, number> {
  const scores = new Map<string, number>();
  const uniqueQueryTerms = [...new Set(queryTerms)];

  if (uniqueQueryTerms.length === 0 || documents.length === 0) {
    return scores;
  }

  const documentCount = documents.length;
  const averageDocumentLength =
    documents.reduce((sum, document) => sum + document.length, 0) / documentCount || 1;
  const documentFrequency = new Map<string, number>();

  for (const term of uniqueQueryTerms) {
    let matches = 0;
    for (const document of documents) {
      if (document.termCounts.has(term)) {
        matches += 1;
      }
    }
    documentFrequency.set(term, matches);
  }

  for (const document of documents) {
    if (document.length === 0) {
      scores.set(document.chunk.id, 0);
      continue;
    }

    let score = 0;
    for (const term of uniqueQueryTerms) {
      const frequency = document.termCounts.get(term) ?? 0;
      const documentsWithTerm = documentFrequency.get(term) ?? 0;

      if (frequency === 0 || documentsWithTerm === 0) {
        continue;
      }

      const idf = Math.log(1 + (documentCount - documentsWithTerm + 0.5) / (documentsWithTerm + 0.5));
      const lengthNormalization = 1 - env.bm25B + env.bm25B * (document.length / averageDocumentLength);
      const termScore =
        (frequency * (env.bm25K1 + 1)) / (frequency + env.bm25K1 * lengthNormalization);
      score += idf * termScore;
    }

    scores.set(document.chunk.id, score);
  }

  return scores;
}

function vectorScore(distance?: number): number {
  if (typeof distance !== "number") {
    return 0;
  }

  return Math.max(0, 1 - distance);
}

function normalizeScore(value: number, maxValue: number): number {
  return maxValue > 0 ? value / maxValue : 0;
}

function chunkFromDoc(doc: FirebaseFirestore.QueryDocumentSnapshot): RetrievedChunk {
  const data = doc.data();
  return {
    id: doc.id,
    text: String(data.text ?? ""),
    fileName: String(data.fileName ?? ""),
    chunkIndex: Number(data.chunkIndex ?? 0),
    distance: typeof data.distance === "number" ? data.distance : undefined
  };
}

export async function retrieveCourseChunks(
  courseId: CourseId,
  question: string,
  rewrittenQuery: string,
  vectorDimension: FirestoreVectorDimension
): Promise<RetrievedChunk[]> {
  if (env.retrievalBackend === "vertex_ai_search") {
    const vertexSearchChunks = await retrieveVertexSearchChunks(courseId, rewrittenQuery || question);

    if (vertexSearchChunks) {
      return vertexSearchChunks;
    }
  }

  const queryText = rewrittenQuery || question;
  const queryVector = await embedText(queryText, vectorDimension, "RETRIEVAL_QUERY");
  const vectorSnapshot = await firestore
    .collection(env.chunksCollection)
    .where("courseId", "==", courseId)
    .findNearest({
      vectorField: vectorFieldForDimension(vectorDimension),
      queryVector,
      limit: env.hybridVectorLimit,
      distanceMeasure: "COSINE",
      distanceResultField: "distance"
    })
    .get();

  const lexicalSnapshot = await firestore
    .collection(env.chunksCollection)
    .where("courseId", "==", courseId)
    .limit(env.hybridLexicalLimit)
    .get();

  const queryTerms = tokenize(`${question} ${queryText}`);
  const candidates = new Map<string, RetrievedChunk>();

  for (const doc of vectorSnapshot.docs) {
    const chunk = chunkFromDoc(doc);
    chunk.vectorScore = vectorScore(chunk.distance);
    candidates.set(chunk.id, chunk);
  }

  const lexicalDocuments = lexicalSnapshot.docs.map((doc) => buildLexicalDocument(chunkFromDoc(doc)));
  const bm25Scores = scoreBm25Documents(queryTerms, lexicalDocuments);

  for (const document of lexicalDocuments) {
    const existing = candidates.get(document.chunk.id) ?? document.chunk;
    existing.lexicalScore = bm25Scores.get(document.chunk.id) ?? 0;
    candidates.set(existing.id, existing);
  }

  const rankedChunks = [...candidates.values()];
  const maxVectorScore = Math.max(...rankedChunks.map((chunk) => chunk.vectorScore ?? 0), 0);
  const maxLexicalScore = Math.max(...rankedChunks.map((chunk) => chunk.lexicalScore ?? 0), 0);

  return rankedChunks
    .map((chunk) => {
      const normalizedVectorScore = normalizeScore(chunk.vectorScore ?? 0, maxVectorScore);
      const normalizedLexicalScore = normalizeScore(chunk.lexicalScore ?? 0, maxLexicalScore);
      return {
        ...chunk,
        hybridScore:
          env.hybridVectorWeight * normalizedVectorScore +
          env.hybridLexicalWeight * normalizedLexicalScore
      };
    })
    .sort((left, right) => (right.hybridScore ?? 0) - (left.hybridScore ?? 0))
    .slice(0, env.retrievalLimit);
}
