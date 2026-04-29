import pdfParse from "pdf-parse";
import { env } from "../config/env.js";

export type TextChunk = {
  text: string;
  chunkIndex: number;
};

export async function extractPdfText(buffer: Buffer): Promise<string> {
  const result = await pdfParse(buffer);
  return result.text.replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim();
}

export function chunkText(text: string): TextChunk[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  const chunks: TextChunk[] = [];
  let start = 0;

  while (start < normalized.length) {
    const end = Math.min(start + env.chunkSize, normalized.length);
    const textChunk = normalized.slice(start, end).trim();

    if (textChunk.length > 0) {
      chunks.push({
        text: textChunk,
        chunkIndex: chunks.length
      });
    }

    if (end >= normalized.length) {
      break;
    }

    start = Math.max(end - env.chunkOverlap, start + 1);
  }

  return chunks;
}
