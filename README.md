# Academic Credit Bank

Course PDF chatbot using Cloud Storage, Firestore vector search, Gemini Embedding 2, Gemini, TypeScript, and Cloud Run.

## Local Development

```bash
npm install
cp .env.example .env
npm run dev:backend
npm run dev:frontend
```

Backend: `http://localhost:8080`

Frontend: `http://localhost:5173`

https://acb-test-helper-entsfzbgya-an.a.run.app

## API

```http
POST /api/ingest/:courseId
POST /api/chat
GET /api/courses
GET /health
```

Chat request:

```json
{
  "courseId": "principles-of-marketing",
  "message": "What is market segmentation?",
  "vectorDimension": 768,
  "chatModel": "gemini-3-pro-preview"
}
```

Supported chat models:

```txt
gemini-3-flash-preview
gemini-3-pro-preview
```

The frontend lets the user switch between Gemini 3 Flash and Gemini 3 Pro before sending a question.
The backend also runs query rewriting with an independent Gemini 3 Flash model before retrieval.

Chat processing pipeline:

```txt
user input query -> query rewriting -> hybrid search -> ranking -> answer generation
```

By default, hybrid search runs locally over Firestore chunks. To use Vertex AI Search's serving stack
instead, create/import a Vertex AI Search data store per course and configure:

```bash
RETRIEVAL_BACKEND=vertex_ai_search
VERTEX_SEARCH_LOCATION=global
VERTEX_SEARCH_COLLECTION=default_collection
VERTEX_SEARCH_SERVING_CONFIG=default_serving_config
VERTEX_SEARCH_DATA_STORES='{"management-information-systems":"mis-data-store","principles-of-marketing":"marketing-data-store","production-management":"production-data-store","theory-of-advertising":"advertising-data-store"}'
```

The default Vertex AI Search ranking expression blends semantic search with BM25 keyword ranking:

```txt
0.7 * rr(semantic_similarity_score, 16) + 0.3 * rr(keyword_similarity_score, 16)
```

## Course Buckets

Each course maps to one Cloud Storage bucket:

```txt
management-information-systems
principles-of-marketing
production-management
theory-of-advertising
```

Each bucket should contain exactly one PDF before ingestion.

## Firestore

Use one Firestore database, `(default)`, and one collection, `pdfChunks`.

Create the required Firestore vector indexes:

```bash
gcloud firestore indexes composite create \
  --project academic-credit-bank \
  --database="(default)" \
  --collection-group=pdfChunks \
  --query-scope=COLLECTION \
  --field-config field-path=courseId,order=ASCENDING \
  --field-config field-path=embedding1536,vector-config='{"dimension":"1536","flat": "{}"}'

gcloud firestore indexes composite create \
  --project academic-credit-bank \
  --database="(default)" \
  --collection-group=pdfChunks \
  --query-scope=COLLECTION \
  --field-config field-path=courseId,order=ASCENDING \
  --field-config field-path=embedding768,vector-config='{"dimension":"768","flat": "{}"}'
```

See `infra/firestore-vector-index.md` for the same index commands.

Ingestion stores two Firestore-supported embedding dimensions per chunk:

```txt
embedding1536: Firestore vector field, searchable
embedding768: Firestore vector field, searchable
```

Each dimension is generated with its own Gemini Embedding request using `outputDimensionality`, so `embedding768` is a native 768-dimensional embedding, not a slice of `embedding1536`.

Firestore vector indexes currently support dimensions up to 2048, so the app lets users choose between `1536` and `768` for Firestore search.

If vectorization returns a Vertex AI `429 RESOURCE_EXHAUSTED` error, request a quota increase for:

```txt
aiplatform.googleapis.com/global_embed_content_requests_per_minute_per_base_model
```

You can also slow ingestion while waiting for quota approval:

```bash
EMBEDDING_REQUEST_DELAY_MS=3000 ./deploy.sh
./vectorize.sh
```

After the indexes are ready and each bucket contains exactly one PDF, store the vectorized chunks in Firestore by running:

```bash
curl -X POST http://localhost:8080/api/ingest/management-information-systems
curl -X POST http://localhost:8080/api/ingest/principles-of-marketing
curl -X POST http://localhost:8080/api/ingest/production-management
curl -X POST http://localhost:8080/api/ingest/theory-of-advertising
```

For Cloud Run, replace `http://localhost:8080` with your backend service URL.

To regenerate all Firestore embeddings after changing embedding models or chunk settings:

```bash
chmod +x vectorize.sh
./vectorize.sh
```

The ingestion endpoint deletes existing chunks for each course before writing new vectors.

## Cloud Run Docker Deployment

```bash
chmod +x deploy.sh
./deploy.sh
```

`deploy.sh` builds and pushes both Docker images, deploys the backend first, reads the backend Cloud Run URL, then builds and deploys the frontend with that URL. You can override defaults when needed:

```bash
PROJECT_ID=academic-credit-bank REGION=asia-northeast1 VERTEX_LOCATION=global ./deploy.sh
```

The backend Cloud Run service account needs `roles/storage.objectViewer`, `roles/datastore.user`, and `roles/aiplatform.user`.
