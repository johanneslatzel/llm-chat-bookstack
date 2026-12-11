import { Entity } from '@johannes.latzel/bookstack-client';
import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ResultStatus,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { parseEntity, parseExportFormat, requireId } from '../lib/params.js';

/** Exports a BookStack book, chapter, or page. */
export class BookstackExportTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_export',
            'Export a BookStack book, chapter, or page. Text formats (html, plaintext, markdown) return the full text; pdf and zip return base64. Shelves have no export endpoint.',
            new ToolParameters(
                {
                    entity: ToolParameterProperty.string('Entity: book, chapter, or page.'),
                    id: ToolParameterProperty.integer('Entity id.'),
                    format: ToolParameterProperty.string(
                        'Format: html, plaintext, markdown, pdf, or zip.',
                    ),
                },
                ['entity', 'id', 'format'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const entity = parseEntity(args.entity);
            if (entity === Entity.Shelf) throw new Error('shelves do not have an export endpoint');
            const id = requireId(args.id, 'id');
            const format = parseExportFormat(args.format);
            const result = await this.client.export(entity, id, format);
            const max = this.toolConfig.maxExportChars;
            if (typeof result === 'string') {
                if (result.length > max) {
                    throw new Error(`export is too large (${result.length} chars, max ${max})`);
                }
                return { result, status: ResultStatus.Success };
            }
            const base64 = result.data.toString('base64');
            if (base64.length > max) {
                throw new Error(`export is too large (${base64.length} base64 chars, max ${max})`);
            }
            return {
                result: `content-type: ${result.contentType || 'application/octet-stream'}\nbase64:\n${base64}`,
                status: ResultStatus.Success,
            };
        });
    }
}
