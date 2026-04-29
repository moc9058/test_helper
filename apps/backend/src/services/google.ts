import { Firestore } from "@google-cloud/firestore";
import { Storage } from "@google-cloud/storage";
import { GoogleGenAI } from "@google/genai";
import { env } from "../config/env.js";

export const firestore = new Firestore({
  projectId: env.googleCloudProject
});

export const storage = new Storage({
  projectId: env.googleCloudProject
});

export const genai = new GoogleGenAI({
  vertexai: true,
  project: env.googleCloudProject,
  location: env.vertexLocation,
  apiVersion: "v1"
});
