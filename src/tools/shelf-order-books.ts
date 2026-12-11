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

/** Sets the exact book order of a shelf. */
export class BookstackShelfOrderBooksTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_shelf_order_books',
            'Set the exact book order of a BookStack shelf. Reads the shelf first and requires the supplied ids to be a strict permutation of its current visible books. Use the add/remove tools to change membership. Concurrent shelf edits may be overwritten.',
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
            const requested = parseBookIds(args.books);
            const { shelf, ids } = await readShelf(this.client, shelfId);
            if (requested.length !== ids.length) {
                throw new Error(
                    `books must contain exactly the ${ids.length} current shelf book ids`,
                );
            }
            const available = new Set(ids);
            const seen = new Set<number>();
            for (const id of requested) {
                if (!available.has(id)) {
                    throw new Error(`book ${id} is not on shelf ${shelfId}`);
                }
                if (seen.has(id)) {
                    throw new Error(`book ${id} appears more than once`);
                }
                seen.add(id);
            }
            if (requested.every((id, index) => id === ids[index])) return this.success(shelf);
            return this.success(await updateBooks(this.client, shelfId, requested));
        });
    }
}
