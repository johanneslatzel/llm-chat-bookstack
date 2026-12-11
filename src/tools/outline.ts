import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { OutputFormat } from '../lib/output.js';
import { pageSourceFromDetail, parseHeadings, stringField } from '../lib/page-source.js';
import { requireId } from '../lib/params.js';

/** Lists the headings of one page. */
export class BookstackPageOutlineTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_page_outline',
            'List the headings of one BookStack page with level, text, character offset, section size, and line number. Uses the markdown source when present, otherwise the stored HTML. Pass an offset to bookstack_page_read to read one section without loading the whole page.',
            new ToolParameters(
                {
                    id: ToolParameterProperty.integer('Page id.'),
                },
                ['id'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const id = requireId(args.id, 'id');
            const detail = await this.client.getPageDetail(id);
            const source = pageSourceFromDetail(detail);
            const headings = parseHeadings(source.content, source.format);
            const items = headings.map((heading) => ({
                level: heading.level,
                text: heading.text,
                offset: heading.offset,
                end_offset: heading.end_offset,
                size: heading.size,
                line: heading.line,
            }));
            return this.structured({
                meta: {
                    id,
                    name: stringField(detail, 'name'),
                    format: source.format,
                    editor: source.editor,
                    total_chars: source.content.length,
                    total_lines: source.content.split('\n').length,
                    headings: items.length,
                },
                items,
                columns: ['level', 'text', 'offset', 'end_offset', 'size', 'line'],
                format: OutputFormat.Json,
                pretty: false,
            });
        });
    }
}
