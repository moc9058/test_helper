import { FieldValue, Timestamp, WriteBatch } from "@google-cloud/firestore";
import { CourseId, courses } from "../config/courses.js";
import { env } from "../config/env.js";
import { vectorDimensions } from "../config/vectorDimensions.js";
import { embedText } from "./embeddings.js";
import { firestore, storage } from "./google.js";
import { chunkText, extractPdfText } from "./pdf.js";

const batchLimit = 400;

async function deleteExistingChunks(courseId: CourseId): Promise<number> {
  const snapshot = await firestore
    .collection(env.chunksCollection)
    .where("courseId", "==", courseId)
    .get();

  let deleted = 0;
  let batch = firestore.batch();
  let batchCount = 0;

  for (const doc of snapshot.docs) {
    batch.delete(doc.ref);
    batchCount += 1;
    deleted += 1;

    if (batchCount >= batchLimit) {
      await batch.commit();
      batch = firestore.batch();
      batchCount = 0;
    }
  }

  if (batchCount > 0) {
    await batch.commit();
  }

  return deleted;
}

async function commitBatch(batch: WriteBatch, count: number): Promise<void> {
  if (count > 0) {
    await batch.commit();
  }
}

export async function ingestCourse(courseId: CourseId) {
  const course = courses[courseId];
  const [files] = await storage.bucket(course.bucket).getFiles();
  const pdfFiles = files.filter((file) => file.name.toLowerCase().endsWith(".pdf"));

  if (pdfFiles.length !== 1) {
    throw new Error(
      `Expected exactly one PDF in bucket ${course.bucket}, found ${pdfFiles.length}.`
    );
  }

  const file = pdfFiles[0];
  const [buffer] = await file.download();
  const extractedText = await extractPdfText(buffer);
  const chunks = chunkText(extractedText);
  const deletedChunks = await deleteExistingChunks(courseId);

  let batch = firestore.batch();
  let batchCount = 0;

  for (const chunk of chunks) {
    const docRef = firestore.collection(env.chunksCollection).doc();
    const searchableEmbeddings: Record<string, FieldValue> = {};

    for (const dimension of vectorDimensions) {
      const embedding = await embedText(chunk.text, dimension, "RETRIEVAL_DOCUMENT");
      searchableEmbeddings[`embedding${dimension}`] = FieldValue.vector(embedding);
    }

    batch.set(docRef, {
      courseId,
      courseName: course.label,
      bucketName: course.bucket,
      fileName: file.name,
      chunkIndex: chunk.chunkIndex,
      text: chunk.text,
      ...searchableEmbeddings,
      createdAt: Timestamp.now()
    });

    batchCount += 1;

    if (batchCount >= batchLimit) {
      await commitBatch(batch, batchCount);
      batch = firestore.batch();
      batchCount = 0;
    }
  }

  await commitBatch(batch, batchCount);

  return {
    courseId,
    fileName: file.name,
    deletedChunks,
    indexedChunks: chunks.length,
    storedDimensions: vectorDimensions,
    searchableDimensions: vectorDimensions
  };
}
