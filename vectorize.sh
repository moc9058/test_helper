#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-academic-credit-bank}"
REGION="${REGION:-asia-northeast1}"
BACKEND_SERVICE="${BACKEND_SERVICE:-acb-test-helper-backend}"

COURSES=(
  "management-information-systems"
  "principles-of-marketing"
  "production-management"
  "theory-of-advertising"
)

if [[ -z "${BACKEND_URL:-}" ]]; then
  BACKEND_URL="$(gcloud run services describe "${BACKEND_SERVICE}" \
    --project "${PROJECT_ID}" \
    --region "${REGION}" \
    --format='value(status.url)')"
fi

BACKEND_URL="${BACKEND_URL%/}"

echo "Backend URL: ${BACKEND_URL}"
echo "Regenerating Firestore embeddings. Existing chunks are deleted per course before reindexing."

for course in "${COURSES[@]}"; do
  echo
  echo "Vectorizing ${course}"
  curl --fail-with-body \
    -X POST "${BACKEND_URL}/api/ingest/${course}"
  echo
done

echo
echo "Vectorization complete."
