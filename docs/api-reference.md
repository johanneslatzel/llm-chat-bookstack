# API Reference

## Shared Output Control

`bookstack_search`, `bookstack_list`, and `bookstack_get` share these parameters:

| Parameter | Type     | Default                                       | Description                                                                     |
| --------- | -------- | --------------------------------------------- | ------------------------------------------------------------------------------- |
| `view`    | string   | `summary` for search and list, `full` for get | `summary` (preset fields), `full` (all fields), or `raw` (unprojected response) |
| `fields`  | string[] | view preset                                   | Only include these top-level fields; overrides the view preset                  |
| `omit`    | string[] | none                                          | Exclude these top-level fields                                                  |
| `format`  | string   | `jsonl` for search and list, `json` for get   | `json`, `jsonl`, `csv`, or `table`                                              |
| `pretty`  | boolean  | `false`                                       | Indent JSON output                                                              |

`bookstack_search` and `bookstack_list` also accept:

| Parameter   | Type    | Default           | Description                            |
| ----------- | ------- | ----------------- | -------------------------------------- |
| `max_items` | integer | all fetched items | Maximum items to return after fetching |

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

`total` is the server-side result count. `count` is the requested page size. `returned` is the number of items actually included in this response. Search metadata contains `query`, optional `types`, `page`, `count`, `total`, `returned`, `truncated`, and `omitted`.

`jsonl` writes the metadata under `_meta` as the first line, then one item per line. `csv` and `table` write a metadata line before the rows.

Truncation happens at item boundaries: `max_items` and the configured `BookstackToolConfig.maxChars` reduce `returned` and set `truncated` plus `omitted`. If even an empty envelope exceeds `maxChars`, the tool falls back to a character slice with a `... [truncated]` marker. `view=raw` returns the unprojected response; it is still JSON-serialized and capped by `maxChars`.

Summary presets:

| Entity  | Fields                                |
| ------- | ------------------------------------- |
| book    | `id`, `name`                          |
| chapter | `id`, `name`, `book_id`               |
| page    | `id`, `name`, `book_id`, `chapter_id` |
| shelf   | `id`, `name`                          |

Search summaries use `id`, `name`, and `type`; `preview_html` is omitted.

## Read Tools

### `bookstack_search`

| Parameter | Type     | Required | Description                                  |
| --------- | -------- | -------- | -------------------------------------------- |
| `query`   | string   | yes      | BookStack search query                       |
| `types`   | string[] | no       | Content types: `book`, `chapter`, and `page` |
| `page`    | integer  | no       | Result page, starting at 1                   |
| `count`   | integer  | no       | Results per page, 1-100 (default 20)         |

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

The remaining fields match `bookstack_create` and are optional, but update requires at least one writable field. Updating chapter `book_id` or page `book_id` or `chapter_id` moves the item.

### `bookstack_delete`

| Parameter | Type    | Required | Description                           |
| --------- | ------- | -------- | ------------------------------------- |
| `entity`  | string  | yes      | `book`, `chapter`, `page`, or `shelf` |
| `id`      | integer | yes      | Entity id                             |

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

The package exports `BookstackToolConfiguration`, `DEFAULT_MAX_CHARS`, `DEFAULT_MAX_EXPORT_CHARS`, `BookstackToolConfig`, `BookstackReadToolPackage`, and `BookstackWriteToolPackage`.
