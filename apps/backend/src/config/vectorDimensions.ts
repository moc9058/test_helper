export const vectorDimensions = [1536, 768] as const;

export type VectorDimension = (typeof vectorDimensions)[number];
export type FirestoreVectorDimension = VectorDimension;

export function isVectorDimension(value: number): value is VectorDimension {
  return vectorDimensions.includes(value as VectorDimension);
}

export function isFirestoreVectorDimension(value: number): value is FirestoreVectorDimension {
  return isVectorDimension(value);
}

export function vectorFieldForDimension(dimension: FirestoreVectorDimension): string {
  return `embedding${dimension}`;
}
