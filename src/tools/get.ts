import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { OutputFormat, OutputView, SUMMARY_FIELDS, projectItems } from '../lib/output.js';
import { parseEntity, readOutputProperties, requireId } from '../lib/params.js';
import { outputArguments } from '../lib/response.js';

/** Reads one BookStack entity. */
export class BookstackGetTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_get',
            'Read one BookStack book, chapter, page, or shelf by id. Returns a meta/items envelope; defaults to full view and json output. Use fields or omit to drop large html or raw_html values.',
            new ToolParameters(
                {
                    entity: ToolParameterProperty.string('Entity: book, chapter, page, or shelf.'),
                    id: ToolParameterProperty.integer('Entity id.'),
                    ...readOutputProperties(),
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
            const output = outputArguments(args, OutputView.Full, OutputFormat.Json);
            const response = await this.client.get(entity, id);
            if (output.view === OutputView.Raw) return this.success(response);
            const projection = projectItems(
                [response],
                output.view,
                SUMMARY_FIELDS[entity],
                output.fields,
                output.omit,
            );
            return this.structured({
                meta: { entity, id, total: 1 },
                items: projection.items,
                columns: projection.columns,
                format: output.format,
                pretty: output.pretty,
            });
        });
    }
}
