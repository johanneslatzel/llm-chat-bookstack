import { PageSourceRequest } from '@johannes.latzel/bookstack-client';
import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ResultStatus,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import {
    pageSourceFromDetail,
    sliceContent,
    stringField,
    type RequestedPageFormat,
} from '../lib/page-source.js';
import {
    optionalInteger,
    optionalNonNegativeInt,
    optionalPositiveInt,
    requireId,
} from '../lib/params.js';

/** Formats accepted by the page read tool. */
const PAGE_FORMATS: Readonly<Record<string, RequestedPageFormat>> = {
    markdown: PageSourceRequest.Markdown,
    raw: PageSourceRequest.Raw,
    html: PageSourceRequest.Html,
    text: 'text',
};

function parsePageFormat(raw: unknown): RequestedPageFormat {
    if (raw === undefined) return PageSourceRequest.Markdown;
    if (typeof raw === 'string') {
        const format = PAGE_FORMATS[raw];
        if (format !== undefined) return format;
    }
    throw new Error('format must be one of: markdown, raw, html, text');
}

/** Reads one page with character-range pagination. */
export class BookstackPageReadTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_page_read',
            'Read one BookStack page as markdown (default), raw stored source, rendered html, or plain text. Use offset and limit to page through large pages; the response reports next_offset and line numbers for continuation. Markdown requests fall back to the stored HTML source for WYSIWYG pages.',
            new ToolParameters(
                {
                    id: ToolParameterProperty.integer('Page id.'),
                    format: ToolParameterProperty.string(
                        'Format: markdown (default), raw, html, or text.',
                    ),
                    offset: optionalInteger('Character offset to start at (0-based).'),
                    limit: optionalInteger(
                        'Maximum characters to return (capped by the configured maxChars).',
                    ),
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
            const format = parsePageFormat(args.format);
            const offset = optionalNonNegativeInt(args.offset, 'offset') ?? 0;
            const requestedLimit = optionalPositiveInt(args.limit, 'limit');
            const limit = Math.min(
                requestedLimit ?? this.toolConfig.maxChars,
                this.toolConfig.maxChars,
            );
            const detail = await this.client.getPageDetail(id);
            const source = pageSourceFromDetail(detail, format);
            const slice = sliceContent(source.content, offset, limit);
            const name = stringField(detail, 'name');
            const fallback = source.fallback ? ', fallback' : '';
            const header = `--- page ${id} "${name}" (${source.format}${fallback}, chars ${slice.offset}-${slice.offset + slice.returned} of ${slice.total}, lines ${slice.start_line}-${slice.end_line} of ${slice.total_lines}) ---`;
            const footer =
                slice.next_offset === undefined
                    ? ''
                    : `\n--- TRUNCATED: continue with offset=${slice.next_offset} ---`;
            return {
                result: `${header}\n${slice.content}${footer}`,
                status: ResultStatus.Success,
            };
        });
    }
}
