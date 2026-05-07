# Cloud Run Deployment

Backend image:

```bash
docker build \
  -f apps/backend/Dockerfile \
  -t us-central1-docker.pkg.dev/academic-credit-bank/cloud-run-source-deploy/academic-credit-bank-api \
  .

docker push us-central1-docker.pkg.dev/academic-credit-bank/cloud-run-source-deploy/academic-credit-bank-api
```

Backend service:

```bash
gcloud run deploy academic-credit-bank-api \
  --image us-central1-docker.pkg.dev/academic-credit-bank/cloud-run-source-deploy/academic-credit-bank-api \
  --project academic-credit-bank \
  --region us-central1 \
  --set-env-vars '^@^GOOGLE_CLOUD_PROJECT=academic-credit-bank@VERTEX_LOCATION=global@EMBEDDING_MODEL=gemini-embedding-2@DEFAULT_VECTOR_DIMENSION=768@CHAT_MODEL=gemini-3-flash-preview@FIRESTORE_CHUNKS_COLLECTION=pdfChunks@RETRIEVAL_BACKEND=vertex_ai_search@VERTEX_SEARCH_LOCATION=global@VERTEX_SEARCH_COLLECTION=default_collection@VERTEX_SEARCH_SERVING_CONFIG=default_serving_config@VERTEX_SEARCH_DATA_STORES={"management-information-systems":"mis-data-store","principles-of-marketing":"marketing-data-store","production-management":"production-data-store","theory-of-advertising":"advertising-data-store"}'
```

Frontend image:

```bash
docker build \
  -f apps/frontend/Dockerfile \
  --build-arg VITE_API_BASE_URL=https://YOUR_BACKEND_URL \
  -t us-central1-docker.pkg.dev/academic-credit-bank/cloud-run-source-deploy/academic-credit-bank-web \
  .

docker push us-central1-docker.pkg.dev/academic-credit-bank/cloud-run-source-deploy/academic-credit-bank-web
```

Frontend service:

```bash
gcloud run deploy academic-credit-bank-web \
  --image us-central1-docker.pkg.dev/academic-credit-bank/cloud-run-source-deploy/academic-credit-bank-web \
  --project academic-credit-bank \
  --region us-central1
```

Backend service account roles:

```txt
roles/storage.objectViewer
roles/datastore.user
roles/aiplatform.user
```

After deployment, ingest each course once:

```bash
curl -X POST https://YOUR_BACKEND_URL/api/ingest/management-information-systems
curl -X POST https://YOUR_BACKEND_URL/api/ingest/principles-of-marketing
curl -X POST https://YOUR_BACKEND_URL/api/ingest/production-management
curl -X POST https://YOUR_BACKEND_URL/api/ingest/theory-of-advertising
```
