import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { booksProperty, requireId } from '../lib/params.js';
import { parseBookIds, readShelf, updateBooks } from '../lib/shelf-state.js';

/** Adds books to a shelf without removing existing books. */
export class BookstackShelfAddBooksTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_shelf_add_books',
            'Add books to a BookStack shelf without removing existing books. Reads the shelf first, appends missing ids, and preserves the current order. Already-present ids are ignored. Concurrent shelf edits may be overwritten.',
            new ToolParameters(
                {
                    shelf_id: ToolParameterProperty.integer('Shelf id.'),
                    books: booksProperty(),
                },
                ['shelf_id', 'books'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const shelfId = requireId(args.shelf_id, 'shelf_id');
            const additions = parseBookIds(args.books);
            const { shelf, ids } = await readShelf(this.client, shelfId);
            const next = [...ids];
            for (const id of additions) {
                if (!next.includes(id)) next.push(id);
            }
            if (next.length === ids.length) return this.success(shelf);
            return this.success(await updateBooks(this.client, shelfId, next));
        });
    }
}
