# Architecture

`llm-chat-bookstack` is the tool layer over `@johannes.latzel/bookstack-client`. The client owns the BookStack REST transport: token auth, `/api` URL handling, request timeouts, configurable 429 retries with exponential backoff and `Retry-After`, caching, and the typed read helpers.

`llm-chat-bookstack` owns the tools, their schemas, and the tool-level configuration. `BookstackToolConfig` is separate from the client `BookstackConfig` interface, which is implemented by `BookstackClientConfiguration`. `maxChars` caps normal serialized tool output. `maxExportChars` caps text and base64 exports; larger exports fail with `BookStack error: export is too large` instead of being truncated.

`BookstackReadToolPackage` groups search, list, get, export, page read, page outline, and recent changes. `BookstackWriteToolPackage` groups create, update, delete, page edit, page append, page/chapter move, and shelf add/remove/order. Both packages take the same client and tool config.

Page tools call the client's cached `getPageDetail` and use the client's `selectPageSource` policy: `markdown` for Markdown-editor pages, otherwise `raw_html` (the editor source); `html` is the rendered reader view and is never written back. `lib/page-source.ts` adds tool-level content handling only: heading parsing, character slicing, insertion, and HTML-to-text previews.

The read tools project and serialize results in the tool layer. Output views, field selection, formats, the metadata envelope, and truncation are documented in [API Reference](api-reference.md).

## BookStack Contract

- Search: `/api/search` with BookStack `{type:...}` filters
- CRUD: `/api/books`, `/api/chapters`, `/api/pages`, `/api/shelves`
- Exports: book, chapter, and page `html|pdf|plaintext|markdown|zip`; shelves have no export
- Lists: `count`, `offset`, `sort`, `filters`
- Search: `query`, `page`, `count`, `preview_html`
- Page reads return `html` (rendered), `raw_html` (stored editor source), `markdown` (Markdown pages only), `editor`, `updated_at`, and `revision_count`
- Page updates accept partial `name`, `html`, `markdown`, `tags`, `priority`, and `changelog`
- Page moves use `book_id` or `chapter_id`; chapter moves use `book_id`
- Shelf add/remove/order tools read the shelf and update the full ordered `books` list; BookStack has no atomic add/remove
- Deletes normally go to the recycle bin
- Image/cover upload uses multipart and is not exposed

The client coalesces concurrent cache misses, expires cached reads after `cacheTtlMs`, bounds cached page details with `cacheMaxPageDetails`, and clears its caches when the connection target or cache settings change and after create, update, or delete.
