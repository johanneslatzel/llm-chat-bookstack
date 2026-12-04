# Architecture

`llm-chat-bookstack` is the tool layer over `@johannes.latzel/bookstack-client`. The client owns the BookStack REST transport: token auth, `/api` URL handling, request timeouts, configurable 429 retries with exponential backoff and `Retry-After`, caching, and the typed read helpers.

`llm-chat-bookstack` owns the tools, their schemas, and the tool-level configuration. `BookstackToolConfig` is separate from the client `BookstackConfig` interface, which is implemented by `BookstackClientConfiguration`. `maxChars` caps normal serialized tool output. `maxExportChars` caps text and base64 exports; larger exports fail with `BookStack error: export is too large` instead of being truncated.

`BookstackReadToolPackage` groups search, list, get, and export. `BookstackWriteToolPackage` groups create, update, and delete. Both packages take the same client and tool config.

The read tools project and serialize results in the tool layer. Output views, field selection, formats, the metadata envelope, and truncation are documented in [API Reference](api-reference.md).

## BookStack Contract

- Search: `/api/search` with BookStack `{type:...}` filters
- CRUD: `/api/books`, `/api/chapters`, `/api/pages`, `/api/shelves`
- Exports: book, chapter, and page `html|pdf|plaintext|markdown|zip`; shelves have no export
- Lists: `count`, `offset`, `sort`, `filters`
- Search: `query`, `page`, `count`
- Deletes normally go to the recycle bin
- Image/cover upload uses multipart and is not exposed

The client coalesces concurrent cache misses, expires cached reads after `cacheTtlMs`, bounds cached page details with `cacheMaxPageDetails`, and clears its caches when the connection target or cache settings change and after create, update, or delete.
