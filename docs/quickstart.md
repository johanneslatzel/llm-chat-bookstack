# Quick Start

## Install

```bash
npm install @johannes.latzel/llm-chat-bookstack @johannes.latzel/bookstack-client @johannes.latzel/llm-chat
```

Node.js 22 or newer is required.

## Basic Usage

`service` is the `ChatService` instance created by the application from `@johannes.latzel/llm-chat`. See the [llm-chat README](https://github.com/johanneslatzel/llm-chat#readme) for constructing a service with a provider.

Set the connection variables from `@johannes.latzel/bookstack-client` before creating the client. See its [environment reference](https://johanneslatzel.github.io/bookstack-client/env/) and the package [Environment Variables](env.md) page for tool settings.

```ts
import { BookstackClient, BookstackClientConfiguration } from '@johannes.latzel/bookstack-client';
import type { ChatService } from '@johannes.latzel/llm-chat';
import {
    BookstackReadToolPackage,
    BookstackToolConfiguration,
    BookstackWriteToolPackage,
} from '@johannes.latzel/llm-chat-bookstack';

export function registerBookstackTools(service: ChatService): void {
    const client = new BookstackClient(new BookstackClientConfiguration());
    const toolConfig = new BookstackToolConfiguration();
    service.tools().add(new BookstackReadToolPackage(client, toolConfig));
    service.tools().add(new BookstackWriteToolPackage(client, toolConfig));
}
```

Examples:

```text
bookstack_search query: "cats" types: ["page"]
bookstack_list entity: "book"
bookstack_get entity: "page" id: 12
bookstack_export entity: "page" id: 12 format: "markdown"
bookstack_page_read id: 12 format: "markdown" offset: 0 limit: 20000
bookstack_page_outline id: 12
bookstack_recent_changes types: ["page"] days: 7
bookstack_page_edit id: 12 old_string: "old" new_string: "new"
bookstack_page_append id: 12 content: "## Notes\n\nText" section: "Overview"
bookstack_create entity: "page" book_id: 1 name: "Notes" markdown: "# Notes"
bookstack_update entity: "page" id: 12 name: "Renamed"
bookstack_delete entity: "page" id: 12
```

## Full API

See [API Reference](api-reference.md).
