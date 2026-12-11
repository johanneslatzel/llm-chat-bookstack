# API Reference

## Shared Output Control

`bookstack_search`, `bookstack_list`, `bookstack_get`, and `bookstack_recent_changes` share these parameters:

| Parameter | Type     | Default                                                       | Description                                                                     |
| --------- | -------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `view`    | string   | `summary` for search, list and recent changes; `full` for get | `summary` (preset fields), `full` (all fields), or `raw` (unprojected response) |
| `fields`  | string[] | view preset                                                   | Only include these top-level fields; overrides the view preset                  |
| `omit`    | string[] | none                                                          | Exclude these top-level fields                                                  |
| `format`  | string   | `jsonl` for search, list and recent changes; `json` for get   | `json`, `jsonl`, `csv`, or `table`                                              |
| `pretty`  | boolean  | `false`                                                       | Indent JSON output                                                              |

`bookstack_search` and `bookstack_list` also accept:

| Parameter   | Type    | Default           | Description                            |
| ----------- | ------- | ----------------- | -------------------------------------- |
| `max_items` | integer | all fetched items | Maximum items to return after fetching |

Search metadata also contains `preview_chars`.

Array parameters accept singular aliases: `filter` for `filters`, `type` for `types`, `field` for `fields`, `omitted` for `omit`, `tag` for `tags`, and `book` for `books`.

Structured output uses a metadata envelope:

```json
{
    "meta": {
        "entity": "book",
        "total": 1,
        "count": 100,
        "offset": 0,
        "returned": 1,
        "truncated": false,
        "omitted": 0
    },
    "items": [{ "id": 1, "name": "Alpha" }]
}
```

The envelope fields are:

| Field       | Meaning                                                   |
| ----------- | --------------------------------------------------------- |
| `entity`    | Entity type for list and get responses; absent for search |
| `total`     | Total records reported by BookStack for the query         |
| `count`     | Requested page size                                       |
| `offset`    | Requested record offset                                   |
| `returned`  | Number of items in `items`                                |
| `truncated` | Whether items or characters were omitted                  |
| `omitted`   | Number of items omitted by `max_items` or `maxChars`      |

`total` is the server-side result count. `count` is the requested page size. `returned` is the number of items included in this response. Search metadata contains `query`, optional `types`, `page`, `count`, `total`, `returned`, `truncated`, and `omitted`.

`jsonl` writes the metadata under `_meta` as the first line, then one item per line. `csv` and `table` write a metadata line before the rows.

Truncation happens at item boundaries: `max_items` and the configured `BookstackToolConfig.maxChars` reduce `returned` and set `truncated` plus `omitted`. If even an empty envelope exceeds `maxChars`, the tool falls back to a character slice with a `... [truncated]` marker. `view=raw` returns the unprojected response; it is still JSON-serialized and capped by `maxChars`.

Summary presets:

| Entity  | Fields                                |
| ------- | ------------------------------------- |
| book    | `id`, `name`                          |
| chapter | `id`, `name`, `book_id`               |
| page    | `id`, `name`, `book_id`, `chapter_id` |
| shelf   | `id`, `name`                          |

Search summaries use `id`, `name`, `type`, and `preview`. `preview` is plain text derived from BookStack's `preview_html`; the raw `preview_html` field is omitted from the summary and remains available with `view=full` or `view=raw`.

## Read Tools

### `bookstack_search`

| Parameter       | Type     | Required | Description                                  |
| --------------- | -------- | -------- | -------------------------------------------- |
| `query`         | string   | yes      | BookStack search query                       |
| `types`         | string[] | no       | Content types: `book`, `chapter`, and `page` |
| `page`          | integer  | no       | Result page, starting at 1                   |
| `count`         | integer  | no       | Results per page, 1-100 (default 20)         |
| `preview_chars` | integer  | no       | Preview length, 1-2000 (default 200)         |

`types` appends BookStack's `{type:...}` filter to the query. BookStack search supports books, chapters, and pages; shelves are not a search type. The shared output control and `max_items` also apply.

### `bookstack_list`

| Parameter | Type     | Required | Description                                           |
| --------- | -------- | -------- | ----------------------------------------------------- |
| `entity`  | string   | yes      | `book`, `chapter`, `page`, or `shelf`                 |
| `count`   | integer  | no       | Records to return, max 500 (server default 100)       |
| `offset`  | integer  | no       | Records to skip                                       |
| `sort`    | string   | no       | Sort field, optionally prefixed with `+` or `-`       |
| `filters` | string[] | no       | Filters as `field[:op]=value`, e.g. `name:like=%cat%` |

The shared output control and `max_items` also apply.

### `bookstack_get`

| Parameter | Type    | Required | Description                           |
| --------- | ------- | -------- | ------------------------------------- |
| `entity`  | string  | yes      | `book`, `chapter`, `page`, or `shelf` |
| `id`      | integer | yes      | Entity id                             |

The shared output control also applies.

### `bookstack_export`

| Parameter | Type    | Required | Description                                        |
| --------- | ------- | -------- | -------------------------------------------------- |
| `entity`  | string  | yes      | `book`, `chapter`, or `page`; shelves are rejected |
| `id`      | integer | yes      | Entity id                                          |
| `format`  | string  | yes      | `html`, `plaintext`, `markdown`, `pdf`, or `zip`   |

Text formats return the full text; `pdf` and `zip` return base64. Exports use `maxExportChars` and never apply the normal `maxChars` truncation. An export larger than `maxExportChars` fails with `BookStack error: export is too large` instead of being truncated.

### `bookstack_page_read`

Reads one page with character-range pagination. Content is returned as a text block with a header and an optional continuation footer, not as the metadata envelope.

| Parameter | Type    | Required | Description                                                       |
| --------- | ------- | -------- | ----------------------------------------------------------------- |
| `id`      | integer | yes      | Page id                                                           |
| `format`  | string  | no       | `markdown` (default), `raw`, `html`, or `text`                    |
| `offset`  | integer | no       | Character offset to start at (0-based)                            |
| `limit`   | integer | no       | Maximum characters to return; capped by the configured `maxChars` |

`markdown` uses the stored Markdown source. WYSIWYG pages have no Markdown, so the tool falls back to `raw_html` and the header reports `fallback`. `raw` reads `raw_html`, `html` reads the rendered HTML, and `text` strips the rendered HTML to plain text. The header reports the character range, total characters, line range, and total lines. When the slice is not the end of the page, a footer reports `next_offset` for continuation. Offsets and line numbers are relative to the selected format.

### `bookstack_page_outline`

Lists the headings of one page. Uses the Markdown source when present, otherwise the stored HTML.

| Parameter | Type    | Required | Description |
| --------- | ------- | -------- | ----------- |
| `id`      | integer | yes      | Page id     |

Returns a metadata envelope with `id`, `name`, `format`, `editor`, `total_chars`, `total_lines`, and `headings`. Each item contains `level`, `text`, `offset`, `end_offset`, `size`, and `line`. A section ends at the next heading. Pass an item's `offset` to `bookstack_page_read` to read one section without loading the whole page.

### `bookstack_recent_changes`

Lists content updated within a rolling day window.

| Parameter | Type     | Required | Description                                           |
| --------- | -------- | -------- | ----------------------------------------------------- |
| `types`   | string[] | no       | `book`, `chapter`, `page`, or `shelf`; default `page` |
| `days`    | integer  | no       | Look-back window, 1-3650 (default 30)                 |
| `limit`   | integer  | no       | Maximum results, 1-100 (default 20)                   |

Each type is listed newest first, rows outside the window are dropped, and the merged rows are sorted by `updated_at`. The shared output control applies.

## Write Tools

### `bookstack_create`

| Parameter             | Type      | Required                                            | Description                                            |
| --------------------- | --------- | --------------------------------------------------- | ------------------------------------------------------ |
| `entity`              | string    | yes                                                 | `book`, `chapter`, `page`, or `shelf`                  |
| `name`                | string    | yes                                                 | Entity name                                            |
| `book_id`             | integer   | chapter yes; page: one of `book_id` or `chapter_id` | Parent book id                                         |
| `chapter_id`          | integer   | page: one of `book_id` or `chapter_id`              | Parent chapter id                                      |
| `html`                | string    | page, one of `html` or `markdown`                   | Page HTML content                                      |
| `markdown`            | string    | page, one of `html` or `markdown`                   | Page markdown content                                  |
| `books`               | integer[] | shelf optional                                      | Ordered book ids                                       |
| `description`         | string    | no                                                  | Plain-text description                                 |
| `description_html`    | string    | no                                                  | HTML description                                       |
| `tags`                | object[]  | no                                                  | Tag objects with `name`, `value`, and optional `order` |
| `priority`            | integer   | no                                                  | Display priority                                       |
| `changelog`           | string    | no                                                  | Page changelog, 1-180 characters                       |
| `default_template_id` | integer   | no                                                  | Default template page id for books and chapters        |

### `bookstack_update`

| Parameter | Type    | Required | Description                           |
| --------- | ------- | -------- | ------------------------------------- |
| `entity`  | string  | yes      | `book`, `chapter`, `page`, or `shelf` |
| `id`      | integer | yes      | Entity id                             |

The remaining fields match `bookstack_create` and are optional, but update requires at least one writable field. Updating chapter `book_id` or page `book_id` or `chapter_id` moves the item. Updating a shelf `books` list replaces its complete ordered assignment; use the shelf tools for incremental changes.

### `bookstack_move`

Moves one page or chapter to a new parent without changing its content.

| Parameter    | Type    | Required                                         | Description                        |
| ------------ | ------- | ------------------------------------------------ | ---------------------------------- |
| `entity`     | string  | yes                                              | `page` or `chapter`                |
| `id`         | integer | yes                                              | Entity id                          |
| `book_id`    | integer | chapter yes; page: one of `book_id`/`chapter_id` | Target book id                     |
| `chapter_id` | integer | page only                                        | Target chapter id; infers the book |

A chapter accepts only `book_id`. A page accepts exactly one of `book_id` or `chapter_id`; supplying `chapter_id` moves the page into that chapter.

### `bookstack_delete`

| Parameter | Type    | Required | Description                           |
| --------- | ------- | -------- | ------------------------------------- |
| `entity`  | string  | yes      | `book`, `chapter`, `page`, or `shelf` |
| `id`      | integer | yes      | Entity id                             |

### `bookstack_page_edit`

Edits one page by exact text replacement in its stored source. The tool reads the page first and sends only the changed source plus `changelog`, so the name, tags, and location are untouched.

| Parameter             | Type    | Required | Description                                                          |
| --------------------- | ------- | -------- | -------------------------------------------------------------------- |
| `id`                  | integer | yes      | Page id                                                              |
| `old_string`          | string  | yes      | Exact literal text; whitespace, line endings, and case must match    |
| `new_string`          | string  | yes      | Replacement text; an empty string deletes the match                  |
| `replace_all`         | boolean | no       | Replace every occurrence; default false (a unique match is required) |
| `dry_run`             | boolean | no       | Report the change without writing; default false                     |
| `expected_updated_at` | string  | no       | Reject the edit when the page `updated_at` differs                   |
| `changelog`           | string  | no       | Revision summary, 1-180 characters                                   |

Markdown pages are edited through `markdown`; WYSIWYG pages are edited through `html` (the stored `raw_html`). Writing HTML to a Markdown page would clear its stored Markdown source, so the tool never does that. `expected_updated_at` is a preflight check: BookStack has no atomic conditional update, so a concurrent save after the check is still possible.

### `bookstack_page_append`

Inserts content at the start or end of a page or a named heading section.

| Parameter   | Type    | Required | Description                                            |
| ----------- | ------- | -------- | ------------------------------------------------------ |
| `id`        | integer | yes      | Page id                                                |
| `content`   | string  | yes      | Content to insert                                      |
| `section`   | string  | no       | Heading text; exact match or a unique substring match  |
| `position`  | string  | no       | `start` or `end` of the page or section; default `end` |
| `changelog` | string  | no       | Revision summary, 1-180 characters                     |

Content must match the page editor: Markdown for Markdown pages, HTML for WYSIWYG pages. The tool sends only the changed source plus `changelog`.

### `bookstack_shelf_add_books`

Adds books to a shelf without removing existing books. Already-present ids are ignored and the current order is preserved.

| Parameter  | Type      | Required | Description     |
| ---------- | --------- | -------- | --------------- |
| `shelf_id` | integer   | yes      | Shelf id        |
| `books`    | integer[] | yes      | Book ids to add |

### `bookstack_shelf_remove_books`

Removes books from a shelf without changing the order of the remaining books.

| Parameter  | Type      | Required | Description        |
| ---------- | --------- | -------- | ------------------ |
| `shelf_id` | integer   | yes      | Shelf id           |
| `books`    | integer[] | yes      | Book ids to remove |

### `bookstack_shelf_order_books`

Sets the exact book order of a shelf.

| Parameter  | Type      | Required | Description                                                |
| ---------- | --------- | -------- | ---------------------------------------------------------- |
| `shelf_id` | integer   | yes      | Shelf id                                                   |
| `books`    | integer[] | yes      | Strict permutation of the shelf's current visible book ids |

The shelf tools read the shelf first and then update the full ordered `books` list, because BookStack has no atomic add/remove. Concurrent shelf edits can be overwritten. Use `bookstack_update` with `books` only when a full replacement is intended.

## Package Classes

`BookstackReadToolPackage` and `BookstackWriteToolPackage` are constructed as `(client, toolConfig)`.

## Configuration

`new BookstackToolConfiguration(overrides?)` reads `LLM_CHAT_BOOKSTACK_MAX_CHARS` and `LLM_CHAT_BOOKSTACK_MAX_EXPORT_CHARS` and applies constructor overrides.

| Override         | Default   | Purpose                         |
| ---------------- | --------- | ------------------------------- |
| `maxChars`       | `20000`   | Cap for normal tool output      |
| `maxExportChars` | `3000000` | Cap for text and base64 exports |

The client configuration is `new BookstackClientConfiguration(overrides?)` from `@johannes.latzel/bookstack-client`. It implements the `BookstackConfig` interface exported by `@johannes.latzel/bookstack-client`.

## Exports

The package exports `BookstackToolConfiguration`, `DEFAULT_MAX_CHARS`, `DEFAULT_MAX_EXPORT_CHARS`, `BookstackReadToolPackage`, and `BookstackWriteToolPackage`; `BookstackToolConfig` is a type-only export.
