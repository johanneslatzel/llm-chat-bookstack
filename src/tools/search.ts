import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { OutputFormat, OutputView, SEARCH_SUMMARY_FIELDS, projectItems } from '../lib/output.js';
import type { ResponseMeta } from '../lib/output.js';
import {
    optionalInteger,
    optionalPositiveInt,
    readOutputProperties,
    requireString,
} from '../lib/params.js';
import { previewFromHtml } from '../lib/page-source.js';
import { outputArguments, responseItems, responseTotal } from '../lib/response.js';

/** Content types accepted by the BookStack search filter. */
export enum SearchType {
    Book = 'book',
    Chapter = 'chapter',
    Page = 'page',
}

/** Maximum results the BookStack search endpoint accepts per page. */
const SEARCH_MAX_COUNT = 100;

/** Default results per search page. */
const SEARCH_DEFAULT_COUNT = 20;

/** Default search result page. */
const SEARCH_DEFAULT_PAGE = 1;

/** Default characters in a search preview. */
const PREVIEW_DEFAULT_CHARS = 200;

/** Maximum characters in a search preview. */
const PREVIEW_MAX_CHARS = 2000;

function parseSearchTypes(raw: unknown): SearchType[] | undefined {
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw)) throw new Error('types must be an array of content types');
    const types: SearchType[] = [];
    for (const entry of raw) {
        switch (entry) {
            case SearchType.Book:
                if (!types.includes(SearchType.Book)) types.push(SearchType.Book);
                break;
            case SearchType.Chapter:
                if (!types.includes(SearchType.Chapter)) types.push(SearchType.Chapter);
                break;
            case SearchType.Page:
                if (!types.includes(SearchType.Page)) types.push(SearchType.Page);
                break;
            default:
                throw new Error('types must contain only: book, chapter, page');
        }
    }
    if (types.length === 0) throw new Error('types must contain at least one content type');
    return types;
}

/** Searches BookStack content. */
export class BookstackSearchTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_search',
            'Search all BookStack content by text. Use types to restrict results to books, chapters, and/or pages. Returns a meta/items envelope; defaults to minimal summary view and jsonl output.',
            new ToolParameters(
                {
                    query: ToolParameterProperty.string('BookStack search query.'),
                    types: ToolParameterProperty.array(
                        'Content types to include: book, chapter, and/or page.',
                        ToolParameterProperty.string('Content type.'),
                    ).accepts('type'),
                    page: optionalInteger('Result page, starting at 1.'),
                    count: optionalInteger(
                        `Results per page, 1-${SEARCH_MAX_COUNT} (default ${SEARCH_DEFAULT_COUNT}).`,
                    ),
                    preview_chars: optionalInteger(
                        `Preview length in characters, 1-${PREVIEW_MAX_CHARS} (default ${PREVIEW_DEFAULT_CHARS}).`,
                    ),
                    ...readOutputProperties(),
                    max_items: optionalInteger('Maximum items to return after fetching.'),
                },
                ['query'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const query = requireString(args.query, 'query');
            const types = parseSearchTypes(args.types);
            const page = optionalPositiveInt(args.page, 'page');
            const count = optionalPositiveInt(args.count, 'count');
            if (count !== undefined && count > SEARCH_MAX_COUNT) {
                throw new Error(`count must be at most ${SEARCH_MAX_COUNT}`);
            }
            const previewChars =
                optionalPositiveInt(args.preview_chars, 'preview_chars') ?? PREVIEW_DEFAULT_CHARS;
            if (previewChars > PREVIEW_MAX_CHARS) {
                throw new Error(`preview_chars must be at most ${PREVIEW_MAX_CHARS}`);
            }
            const searchQuery = types === undefined ? query : `${query} {type:${types.join('|')}}`;
            const output = outputArguments(args, OutputView.Summary, OutputFormat.Jsonl);
            const response = await this.client.search(searchQuery, { page, count });
            if (output.view === OutputView.Raw) return this.success(response);
            const items = responseItems(response).map((item) => {
                const preview = previewFromHtml(item['preview_html'], previewChars);
                return preview === undefined ? item : { ...item, preview };
            });
            const projection = projectItems(
                items,
                output.view,
                SEARCH_SUMMARY_FIELDS,
                output.fields,
                output.omit,
            );
            const meta: ResponseMeta = {
                query,
                page: page ?? SEARCH_DEFAULT_PAGE,
                count: count ?? SEARCH_DEFAULT_COUNT,
                total: responseTotal(response, items.length),
                preview_chars: previewChars,
            };
            if (types !== undefined) meta['types'] = types.join('|');
            return this.structured({
                meta,
                items: projection.items,
                columns: projection.columns,
                format: output.format,
                pretty: output.pretty,
                maxItems: optionalPositiveInt(args.max_items, 'max_items'),
            });
        });
    }
}
