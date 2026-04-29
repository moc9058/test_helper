# Firestore Vector Index

The backend stores all course PDF chunks in one collection named `pdfChunks`.

Create one composite vector index for each Firestore-searchable dimension.

1536 dimensions:

```bash
gcloud firestore indexes composite create \
  --project academic-credit-bank \
  --database="(default)" \
  --collection-group=pdfChunks \
  --query-scope=COLLECTION \
  --field-config field-path=courseId,order=ASCENDING \
  --field-config field-path=embedding1536,vector-config='{"dimension":"1536","flat": "{}"}'
```

768 dimensions:

```bash
gcloud firestore indexes composite create \
  --project academic-credit-bank \
  --database="(default)" \
  --collection-group=pdfChunks \
  --query-scope=COLLECTION \
  --field-config field-path=courseId,order=ASCENDING \
  --field-config field-path=embedding768,vector-config='{"dimension":"768","flat": "{}"}'
```

The app does not store 3072-dimensional embeddings because Firestore vector indexes currently support dimensions up to 2048.
