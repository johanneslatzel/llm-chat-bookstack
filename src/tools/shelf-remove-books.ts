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

/** Removes books from a shelf without changing the order of the rest. */
export class BookstackShelfRemoveBooksTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_shelf_remove_books',
            'Remove books from a BookStack shelf without changing the order of the remaining books. Reads the shelf first, removes the requested ids, and updates the ordered books list. Concurrent shelf edits may be overwritten.',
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
            const removals = new Set(parseBookIds(args.books));
            const { shelf, ids } = await readShelf(this.client, shelfId);
            const next = ids.filter((id) => !removals.has(id));
            if (next.length === ids.length) return this.success(shelf);
            return this.success(await updateBooks(this.client, shelfId, next));
        });
    }
}
