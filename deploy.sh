#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-academic-credit-bank}"
REGION="${REGION:-asia-northeast1}"
REPO="${REPO:-acb-docker}"
FRONTEND_SERVICE="${FRONTEND_SERVICE:-acb-test-helper}"
BACKEND_SERVICE="${BACKEND_SERVICE:-acb-test-helper-backend}"
BACKEND_IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${BACKEND_SERVICE}:latest"
FRONTEND_IMAGE="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO}/${FRONTEND_SERVICE}:latest"

GOOGLE_CLOUD_PROJECT="${GOOGLE_CLOUD_PROJECT:-$PROJECT_ID}"
VERTEX_LOCATION="${VERTEX_LOCATION:-global}"
EMBEDDING_MODEL="${EMBEDDING_MODEL:-gemini-embedding-2}"
DEFAULT_VECTOR_DIMENSION="${DEFAULT_VECTOR_DIMENSION:-768}"
CHAT_MODEL="${CHAT_MODEL:-gemini-3-flash-preview}"
FIRESTORE_CHUNKS_COLLECTION="${FIRESTORE_CHUNKS_COLLECTION:-pdfChunks}"
CORS_ORIGIN="${CORS_ORIGIN:-*}"
EMBEDDING_MAX_RETRIES="${EMBEDDING_MAX_RETRIES:-6}"
EMBEDDING_RETRY_BASE_DELAY_MS="${EMBEDDING_RETRY_BASE_DELAY_MS:-2000}"
EMBEDDING_REQUEST_DELAY_MS="${EMBEDDING_REQUEST_DELAY_MS:-500}"

echo "Project: ${PROJECT_ID}"
echo "Region: ${REGION}"
echo "Artifact Registry repo: ${REPO}"

if ! gcloud artifacts repositories describe "${REPO}" \
  --project "${PROJECT_ID}" \
  --location "${REGION}" >/dev/null 2>&1; then
  echo "Creating Artifact Registry repo: ${REPO}"
  gcloud artifacts repositories create "${REPO}" \
    --project "${PROJECT_ID}" \
    --repository-format=docker \
    --location "${REGION}"
fi

echo "Configuring Docker auth for ${REGION}-docker.pkg.dev"
gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet

echo "Building backend image: ${BACKEND_IMAGE}"
docker build \
  -f apps/backend/Dockerfile \
  -t "${BACKEND_IMAGE}" \
  .

echo "Pushing backend image"
docker push "${BACKEND_IMAGE}"

echo "Deploying backend service: ${BACKEND_SERVICE}"
gcloud run deploy "${BACKEND_SERVICE}" \
  --image "${BACKEND_IMAGE}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars "GOOGLE_CLOUD_PROJECT=${GOOGLE_CLOUD_PROJECT},VERTEX_LOCATION=${VERTEX_LOCATION},EMBEDDING_MODEL=${EMBEDDING_MODEL},DEFAULT_VECTOR_DIMENSION=${DEFAULT_VECTOR_DIMENSION},CHAT_MODEL=${CHAT_MODEL},FIRESTORE_CHUNKS_COLLECTION=${FIRESTORE_CHUNKS_COLLECTION},CORS_ORIGIN=${CORS_ORIGIN},EMBEDDING_MAX_RETRIES=${EMBEDDING_MAX_RETRIES},EMBEDDING_RETRY_BASE_DELAY_MS=${EMBEDDING_RETRY_BASE_DELAY_MS},EMBEDDING_REQUEST_DELAY_MS=${EMBEDDING_REQUEST_DELAY_MS}"

BACKEND_URL="$(gcloud run services describe "${BACKEND_SERVICE}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --format='value(status.url)')"

echo "Backend URL: ${BACKEND_URL}"

echo "Building frontend image: ${FRONTEND_IMAGE}"
docker build \
  -f apps/frontend/Dockerfile \
  --build-arg "VITE_API_BASE_URL=${BACKEND_URL}" \
  -t "${FRONTEND_IMAGE}" \
  .

echo "Pushing frontend image"
docker push "${FRONTEND_IMAGE}"

echo "Deploying frontend service: ${FRONTEND_SERVICE}"
gcloud run deploy "${FRONTEND_SERVICE}" \
  --image "${FRONTEND_IMAGE}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated

FRONTEND_URL="$(gcloud run services describe "${FRONTEND_SERVICE}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --format='value(status.url)')"

echo
echo "Deployment complete."
echo "Frontend: ${FRONTEND_URL}"
echo "Backend:  ${BACKEND_URL}"
