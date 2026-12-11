import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { parseEntity } from '../lib/params.js';
import { buildPayload, writeProperties } from '../lib/write-payload.js';

/** Creates a BookStack entity. */
export class BookstackCreateTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_create',
            'Create a BookStack book, chapter, page, or shelf. Required fields depend on entity: book=name; chapter=book_id+name; page=book_id or chapter_id + name + html or markdown; shelf=name. Image upload is not supported.',
            new ToolParameters(
                {
                    entity: ToolParameterProperty.string('Entity: book, chapter, page, or shelf.'),
                    ...writeProperties(),
                },
                ['entity'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const entity = parseEntity(args.entity);
            const payload = buildPayload(entity, args, true);
            return this.success(await this.client.create(entity, payload));
        });
    }
}
