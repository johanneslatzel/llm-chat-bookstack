import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ResultStatus,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { parseEntity, requireId } from '../lib/params.js';

/** Deletes a BookStack entity. */
export class BookstackDeleteTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_delete',
            'Delete a BookStack book, chapter, page, or shelf by id. BookStack normally moves the item to the recycle bin.',
            new ToolParameters(
                {
                    entity: ToolParameterProperty.string('Entity: book, chapter, page, or shelf.'),
                    id: ToolParameterProperty.integer('Entity id.'),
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
            await this.client.remove(entity, id);
            return { result: `deleted ${entity} ${id}`, status: ResultStatus.Success };
        });
    }
}
