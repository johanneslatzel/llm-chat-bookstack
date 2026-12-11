import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { OutputFormat, OutputView, SUMMARY_FIELDS, projectItems } from '../lib/output.js';
import type { ResponseMeta } from '../lib/output.js';
import {
    optionalInteger,
    optionalNonNegativeInt,
    optionalPositiveInt,
    parseEntity,
    readOutputProperties,
    requireString,
    stringListProperty,
} from '../lib/params.js';
import { outputArguments, responseItems, responseTotal } from '../lib/response.js';

/** Maximum records the BookStack list endpoint accepts per request. */
const LIST_MAX_COUNT = 500;

/** Default records requested when `count` is omitted. */
const LIST_DEFAULT_COUNT = 100;

function parseFilters(raw: unknown): string[] | undefined {
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw)) throw new Error('filters must be an array of filter strings');
    const filters = raw.map((entry, index) => requireString(entry, `filters[${index}]`));
    if (filters.length === 0) throw new Error('filters must contain at least one filter');
    return [...new Set(filters)];
}

/** Lists a BookStack entity. */
export class BookstackListTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_list',
            `List BookStack books, chapters, pages, or shelves. Supports count (max ${LIST_MAX_COUNT}), offset, sort (+/-field), and filters of the form field[:op]=value. Returns a meta/items envelope; defaults to minimal summary view and jsonl output.`,
            new ToolParameters(
                {
                    entity: ToolParameterProperty.string('Entity: book, chapter, page, or shelf.'),
                    count: optionalInteger(
                        `Records to return, max ${LIST_MAX_COUNT} (default ${LIST_DEFAULT_COUNT}).`,
                    ),
                    offset: optionalInteger('Records to skip.'),
                    sort: ToolParameterProperty.string(
                        'Sort field, optionally prefixed with + or -.',
                    ),
                    filters: stringListProperty(
                        'Filters applied by BookStack.',
                        'Filter as field[:op]=value, e.g. name:like=%cat%.',
                    ).accepts('filter'),
                    ...readOutputProperties(),
                    max_items: optionalInteger('Maximum items to return after fetching.'),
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
            const count = optionalPositiveInt(args.count, 'count');
            if (count !== undefined && count > LIST_MAX_COUNT) {
                throw new Error(`count must be at most ${LIST_MAX_COUNT}`);
            }
            const offset = optionalNonNegativeInt(args.offset, 'offset');
            const sort = args.sort === undefined ? undefined : requireString(args.sort, 'sort');
            const filters = parseFilters(args.filters);
            const output = outputArguments(args, OutputView.Summary, OutputFormat.Jsonl);
            const response = await this.client.list(entity, { count, offset, sort, filters });
            if (output.view === OutputView.Raw) return this.success(response);
            const items = responseItems(response);
            const projection = projectItems(
                items,
                output.view,
                SUMMARY_FIELDS[entity],
                output.fields,
                output.omit,
            );
            const meta: ResponseMeta = {
                entity,
                count: count ?? LIST_DEFAULT_COUNT,
                offset: offset ?? 0,
                total: responseTotal(response, items.length),
            };
            if (sort !== undefined) meta['sort'] = sort;
            if (filters !== undefined) meta['filters'] = filters.join(', ');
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
