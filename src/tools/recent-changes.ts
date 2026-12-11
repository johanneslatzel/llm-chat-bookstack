import { Entity } from '@johannes.latzel/bookstack-client';
import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { OutputFormat, OutputView, projectItems } from '../lib/output.js';
import type { ResponseMeta } from '../lib/output.js';
import {
    optionalInteger,
    optionalPositiveInt,
    parseEntity,
    readOutputProperties,
} from '../lib/params.js';
import { outputArguments, responseItems } from '../lib/response.js';

/** Default look-back window in days. */
const DEFAULT_DAYS = 30;

/** Maximum look-back window in days. */
const MAX_DAYS = 3650;

/** Default number of results. */
const DEFAULT_LIMIT = 20;

/** Maximum number of results. */
const MAX_LIMIT = 100;

/** Milliseconds in one day. */
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

/** Summary fields for recent-change rows. */
const RECENT_SUMMARY_FIELDS: readonly string[] = [
    'type',
    'id',
    'name',
    'book_id',
    'chapter_id',
    'updated_at',
    'updated_by',
];

function parseTypes(raw: unknown): Entity[] {
    if (raw === undefined) return [Entity.Page];
    if (!Array.isArray(raw)) throw new Error('types must be an array of entity names');
    if (raw.length === 0) throw new Error('types must contain at least one entity');
    const entities: Entity[] = [];
    for (const entry of raw) {
        const entity = parseEntity(entry);
        if (!entities.includes(entity)) entities.push(entity);
    }
    return entities;
}

function updatedTimestamp(row: Record<string, unknown>): number {
    return Date.parse(String(row['updated_at'] ?? ''));
}

/** Lists content changed within a rolling day window. */
export class BookstackRecentChangesTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_recent_changes',
            'List BookStack content updated within a rolling day window. Defaults to pages from the last 30 days, sorted newest first. Use types to include books, chapters, or shelves. Returns a meta/items envelope; defaults to summary view and jsonl output.',
            new ToolParameters(
                {
                    types: ToolParameterProperty.array(
                        'Entity types to include: book, chapter, page, and/or shelf.',
                        ToolParameterProperty.string('Entity type.'),
                    ).accepts('type'),
                    days: optionalInteger(
                        `Look-back window in days, 1-${MAX_DAYS} (default ${DEFAULT_DAYS}).`,
                    ),
                    limit: optionalInteger(
                        `Maximum results, 1-${MAX_LIMIT} (default ${DEFAULT_LIMIT}).`,
                    ),
                    ...readOutputProperties(),
                },
                [],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const entities = parseTypes(args.types);
            const days = optionalPositiveInt(args.days, 'days') ?? DEFAULT_DAYS;
            if (days > MAX_DAYS) throw new Error(`days must be at most ${MAX_DAYS}`);
            const limit = optionalPositiveInt(args.limit, 'limit') ?? DEFAULT_LIMIT;
            if (limit > MAX_LIMIT) throw new Error(`limit must be at most ${MAX_LIMIT}`);
            const output = outputArguments(args, OutputView.Summary, OutputFormat.Jsonl);
            const since = Date.now() - days * MILLISECONDS_PER_DAY;
            const candidates: Array<Record<string, unknown>> = [];
            for (const entity of entities) {
                const response = await this.client.list(entity, {
                    count: limit,
                    sort: '-updated_at',
                });
                for (const row of responseItems(response)) {
                    const timestamp = updatedTimestamp(row);
                    if (Number.isNaN(timestamp) || timestamp < since) continue;
                    candidates.push({ ...row, type: entity });
                }
            }
            candidates.sort((left, right) => updatedTimestamp(right) - updatedTimestamp(left));
            if (output.view === OutputView.Raw) {
                return this.success({
                    data: candidates,
                    meta: { types: entities.join('|'), days, since: new Date(since).toISOString() },
                });
            }
            const projection = projectItems(
                candidates,
                output.view,
                RECENT_SUMMARY_FIELDS,
                output.fields,
                output.omit,
            );
            const meta: ResponseMeta = {
                types: entities.join('|'),
                days,
                since: new Date(since).toISOString(),
                total: candidates.length,
            };
            return this.structured({
                meta,
                items: projection.items,
                columns: projection.columns,
                format: output.format,
                pretty: output.pretty,
                maxItems: limit,
            });
        });
    }
}
