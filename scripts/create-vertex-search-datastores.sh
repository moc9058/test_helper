#!/usr/bin/env bash
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-academic-credit-bank}"
LOCATION="${VERTEX_SEARCH_LOCATION:-global}"
COLLECTION="${VERTEX_SEARCH_COLLECTION:-default_collection}"
SERVING_CONFIG="${VERTEX_SEARCH_SERVING_CONFIG:-default_serving_config}"
RECONCILIATION_MODE="${RECONCILIATION_MODE:-FULL}"
CHUNK_SIZE="${VERTEX_SEARCH_CHUNK_SIZE:-500}"
INCLUDE_ANCESTOR_HEADINGS="${VERTEX_SEARCH_INCLUDE_ANCESTOR_HEADINGS:-true}"
ENABLE_DISCOVERY_ENGINE_API="${ENABLE_DISCOVERY_ENGINE_API:-true}"
COURSE_IDS="${COURSE_IDS:-management-information-systems principles-of-marketing production-management theory-of-advertising}"

if [[ "${LOCATION}" == "global" ]]; then
  API_HOST="discoveryengine.googleapis.com"
else
  API_HOST="${LOCATION}-discoveryengine.googleapis.com"
fi

BASE_URL="https://${API_HOST}/v1/projects/${PROJECT_ID}/locations/${LOCATION}/collections/${COLLECTION}"

if [[ "${ENABLE_DISCOVERY_ENGINE_API}" == "true" ]]; then
  echo "Ensuring Discovery Engine API is enabled for ${PROJECT_ID}"
  gcloud services enable discoveryengine.googleapis.com --project "${PROJECT_ID}"
fi

TOKEN="$(gcloud auth print-access-token)"

declare -A COURSE_BUCKETS=(
  ["management-information-systems"]="management-information-systems"
  ["principles-of-marketing"]="principles-of-marketing"
  ["production-management"]="production-management"
  ["theory-of-advertising"]="theory-of-advertising"
)

declare -A COURSE_LABELS=(
  ["management-information-systems"]="Management Information Systems"
  ["principles-of-marketing"]="Principles of Marketing"
  ["production-management"]="Production Management"
  ["theory-of-advertising"]="Theory of Advertising"
)

declare -A DATA_STORES=(
  ["management-information-systems"]="mis-data-store"
  ["principles-of-marketing"]="marketing-data-store"
  ["production-management"]="production-data-store"
  ["theory-of-advertising"]="advertising-data-store"
)

request() {
  local method="$1"
  local url="$2"
  local body="${3:-}"
  local response
  local status
  local response_file

  response_file="$(mktemp)"

  if [[ -n "${body}" ]]; then
    status="$(curl -sS -o "${response_file}" -w "%{http_code}" -X "${method}" \
      -H "Authorization: Bearer ${TOKEN}" \
      -H "Content-Type: application/json" \
      -H "X-Goog-User-Project: ${PROJECT_ID}" \
      "${url}" \
      -d "${body}")"
  else
    status="$(curl -sS -o "${response_file}" -w "%{http_code}" -X "${method}" \
      -H "Authorization: Bearer ${TOKEN}" \
      -H "X-Goog-User-Project: ${PROJECT_ID}" \
      "${url}")"
  fi

  response="$(cat "${response_file}")"
  rm -f "${response_file}"
  printf "%s" "${response}"

  if [[ "${status}" -ge 400 ]]; then
    echo
    echo "Request failed with HTTP ${status}: ${method} ${url}" >&2
    return 1
  fi
}

create_data_store() {
  local course_id="$1"
  local data_store_id="${DATA_STORES[$course_id]}"
  local display_name="${COURSE_LABELS[$course_id]}"
  local url="${BASE_URL}/dataStores?dataStoreId=${data_store_id}"
  local existing_url="${BASE_URL}/dataStores/${data_store_id}"
  local status

  status="$(curl -sS -o /dev/null -w "%{http_code}" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "X-Goog-User-Project: ${PROJECT_ID}" \
    "${existing_url}")"

  if [[ "${status}" == "200" ]]; then
    echo "Data store already exists: ${data_store_id}"
    return
  fi

  if [[ "${status}" != "404" ]]; then
    request GET "${existing_url}" >/dev/null
  fi

  echo "Creating data store: ${data_store_id}"
  request POST "${url}" "{
    \"displayName\": \"${display_name}\",
    \"industryVertical\": \"GENERIC\",
    \"solutionTypes\": [\"SOLUTION_TYPE_SEARCH\"],
    \"contentConfig\": \"CONTENT_REQUIRED\",
    \"documentProcessingConfig\": {
      \"chunkingConfig\": {
        \"layoutBasedChunkingConfig\": {
          \"chunkSize\": ${CHUNK_SIZE},
          \"includeAncestorHeadings\": ${INCLUDE_ANCESTOR_HEADINGS}
        }
      },
      \"defaultParsingConfig\": {
        \"layoutParsingConfig\": {}
      }
    }
  }"
  echo
}

import_course_pdf() {
  local course_id="$1"
  local bucket="${COURSE_BUCKETS[$course_id]}"
  local data_store_id="${DATA_STORES[$course_id]}"
  local url="${BASE_URL}/dataStores/${data_store_id}/branches/0/documents:import"

  echo "Importing gs://${bucket}/*.pdf into ${data_store_id}"
  request POST "${url}" "{
    \"gcsSource\": {
      \"inputUris\": [\"gs://${bucket}/*.pdf\"],
      \"dataSchema\": \"content\"
    },
    \"reconciliationMode\": \"${RECONCILIATION_MODE}\"
  }"
  echo
}

for course_id in ${COURSE_IDS}; do
  if [[ -z "${COURSE_BUCKETS[$course_id]:-}" ]]; then
    echo "Unknown course id: ${course_id}" >&2
    exit 1
  fi

  create_data_store "${course_id}"
  import_course_pdf "${course_id}"
done

cat <<EOF

Use this backend configuration to query Vertex AI Search:

RETRIEVAL_BACKEND=vertex_ai_search
VERTEX_SEARCH_LOCATION=${LOCATION}
VERTEX_SEARCH_COLLECTION=${COLLECTION}
VERTEX_SEARCH_SERVING_CONFIG=${SERVING_CONFIG}
VERTEX_SEARCH_DATA_STORES='{"management-information-systems":"${DATA_STORES[management-information-systems]}","principles-of-marketing":"${DATA_STORES[principles-of-marketing]}","production-management":"${DATA_STORES[production-management]}","theory-of-advertising":"${DATA_STORES[theory-of-advertising]}"}'
EOF
