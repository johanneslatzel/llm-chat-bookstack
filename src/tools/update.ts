import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { hasFields, parseEntity, requireId } from '../lib/params.js';
import { buildPayload, writeProperties } from '../lib/write-payload.js';

/** Updates a BookStack entity. */
export class BookstackUpdateTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_update',
            'Update a BookStack book, chapter, page, or shelf. Only provided fields change. Updating a chapter book_id or a page book_id/chapter_id moves it. Page changelog is supported.',
            new ToolParameters(
                {
                    entity: ToolParameterProperty.string('Entity: book, chapter, page, or shelf.'),
                    id: ToolParameterProperty.integer('Entity id.'),
                    ...writeProperties(),
                },
                ['entity', 'id'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const entity = parseEntity(args.entity);
            const id = requireId(args.id, 'id');
            const payload = buildPayload(entity, args, false);
            if (!hasFields(payload)) throw new Error('provide at least one field to update');
            return this.success(await this.client.update(entity, id, payload));
        });
    }
}
