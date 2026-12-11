import { Entity } from '@johannes.latzel/bookstack-client';

/** How much of each BookStack object is returned. */
export enum OutputView {
    /** Preset fields for the entity or search result. */
    Summary = 'summary',
    /** Every field in the BookStack object. */
    Full = 'full',
    /** Unprojected response; still JSON-serialized and capped by `maxChars`. */
    Raw = 'raw',
}

/** Serialization format for tool output. */
export enum OutputFormat {
    /** A single JSON object with metadata and items. */
    Json = 'json',
    /** A metadata line followed by one JSON object per item. */
    Jsonl = 'jsonl',
    /** A metadata comment, a header row, and comma-separated values. */
    Csv = 'csv',
    /** A metadata line followed by a Markdown table. */
    Table = 'table',
}

/** One projected BookStack object. */
export type OutputItem = Record<string, unknown>;

/** Metadata placed next to or above the output items. */
export type ResponseMeta = Record<string, string | number | boolean | undefined>;

/** Summary fields used for `view=summary` per entity. */
export const SUMMARY_FIELDS: Record<Entity, readonly string[]> = {
    [Entity.Book]: ['id', 'name'],
    [Entity.Chapter]: ['id', 'name', 'book_id'],
    [Entity.Page]: ['id', 'name', 'book_id', 'chapter_id'],
    [Entity.Shelf]: ['id', 'name'],
};

/** Summary fields used for `bookstack_search` results. */
export const SEARCH_SUMMARY_FIELDS: readonly string[] = ['id', 'name', 'type', 'preview'];

/** Indentation used for pretty JSON output. */
export const JSON_INDENT = 2;

/** Characters reserved for the truncation marker. */
export const TRUNCATION_RESERVE_CHARS = 20;

/** Marker appended when output cannot fit the character cap. */
export const TRUNCATION_MARKER = '\n... [truncated]';

function isOutputView(value: unknown): value is OutputView {
    return Object.values(OutputView).some((item) => item === value);
}

function isOutputFormat(value: unknown): value is OutputFormat {
    return Object.values(OutputFormat).some((item) => item === value);
}

/**
 * Parses a view argument.
 *
 * @param raw - Raw tool argument.
 * @param fallback - View used when the argument is omitted.
 * @returns The parsed view.
 */
export function parseView(raw: unknown, fallback: OutputView): OutputView {
    if (raw === undefined) return fallback;
    if (isOutputView(raw)) return raw;
    throw new Error(`view must be one of: ${Object.values(OutputView).join(', ')}`);
}

/**
 * Parses an output format argument.
 *
 * @param raw - Raw tool argument.
 * @param fallback - Format used when the argument is omitted.
 * @returns The parsed format.
 */
export function parseOutputFormat(raw: unknown, fallback: OutputFormat): OutputFormat {
    if (raw === undefined) return fallback;
    if (isOutputFormat(raw)) return raw;
    throw new Error(`format must be one of: ${Object.values(OutputFormat).join(', ')}`);
}

/**
 * Parses an optional list of field names, trimming and deduplicating them.
 *
 * @param raw - Raw tool argument.
 * @param name - Argument name used in error messages.
 * @returns The parsed field list, or `undefined` when omitted.
 */
export function parseFieldList(raw: unknown, name: string): string[] | undefined {
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw)) throw new Error(`${name} must be an array of field names`);
    const fields: string[] = [];
    for (const entry of raw) {
        if (typeof entry !== 'string' || entry.trim() === '') {
            throw new Error(`${name} must contain non-empty strings`);
        }
        const field = entry.trim();
        if (!fields.includes(field)) fields.push(field);
    }
    if (fields.length === 0) throw new Error(`${name} must contain at least one field`);
    return fields;
}

/**
 * Parses an optional boolean argument.
 *
 * @param raw - Raw tool argument.
 * @param name - Argument name used in error messages.
 * @param fallback - Value used when the argument is omitted.
 * @returns The parsed boolean.
 */
export function parseBoolean(raw: unknown, name: string, fallback: boolean): boolean {
    if (raw === undefined) return fallback;
    if (typeof raw !== 'boolean') throw new Error(`${name} must be a boolean`);
    return raw;
}

/** Projected items and the column order used by the tabular formats. */
export interface Projection {
    /** Projected items. */
    items: OutputItem[];
    /** Column order for CSV and table output. */
    columns: string[];
}

/**
 * Projects items to the selected view or field list.
 *
 * `fields` overrides the view preset. `omit` removes fields from either the
 * preset or the full object.
 *
 * @param items - Source items.
 * @param view - Summary or full projection.
 * @param presetFields - Fields used by the summary view.
 * @param fields - Explicit fields that override the preset.
 * @param omit - Fields to remove after selection.
 * @returns Projected items and their column order.
 */
export function projectItems(
    items: readonly OutputItem[],
    view: Exclude<OutputView, OutputView.Raw>,
    presetFields: readonly string[],
    fields: readonly string[] | undefined,
    omit: readonly string[] | undefined,
): Projection {
    const omitted = new Set(omit ?? []);
    const selected = fields ?? (view === OutputView.Summary ? presetFields : undefined);
    if (selected !== undefined) {
        const columns = selected.filter((field) => !omitted.has(field));
        return {
            items: items.map((item) => {
                const projected: OutputItem = {};
                for (const field of columns) {
                    if (item[field] !== undefined) projected[field] = item[field];
                }
                return projected;
            }),
            columns,
        };
    }

    const columns: string[] = [];
    for (const item of items) {
        for (const key of Object.keys(item)) {
            if (!omitted.has(key) && !columns.includes(key)) columns.push(key);
        }
    }
    return {
        items: items.map((item) => {
            const projected: OutputItem = {};
            for (const key of columns) {
                if (item[key] !== undefined) projected[key] = item[key];
            }
            return projected;
        }),
        columns,
    };
}

function cellValue(value: unknown): string {
    if (value === null || value === undefined) return '';
    if (typeof value === 'string') return value;
    if (typeof value === 'number' || typeof value === 'boolean') return String(value);
    return JSON.stringify(value);
}

function csvValue(value: unknown): string {
    const text = cellValue(value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function tableValue(value: unknown): string {
    return cellValue(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function serialize(
    format: OutputFormat,
    meta: ResponseMeta,
    items: readonly OutputItem[],
    columns: readonly string[],
    pretty: boolean,
): string {
    if (format === OutputFormat.Json) {
        return JSON.stringify({ meta, items }, null, pretty ? JSON_INDENT : 0);
    }
    if (format === OutputFormat.Jsonl) {
        return [JSON.stringify({ _meta: meta }), ...items.map((item) => JSON.stringify(item))].join(
            '\n',
        );
    }
    if (format === OutputFormat.Csv) {
        const lines = [`# meta: ${JSON.stringify(meta)}`];
        if (columns.length > 0) {
            lines.push(columns.map(csvValue).join(','));
            for (const item of items) {
                lines.push(columns.map((column) => csvValue(item[column])).join(','));
            }
        }
        return lines.join('\n');
    }
    const lines = [`meta: ${JSON.stringify(meta)}`, ''];
    if (columns.length > 0) {
        lines.push(`| ${columns.map(tableValue).join(' | ')} |`);
        lines.push(`| ${columns.map(() => '---').join(' | ')} |`);
        for (const item of items) {
            lines.push(`| ${columns.map((column) => tableValue(item[column])).join(' | ')} |`);
        }
    }
    return lines.join('\n');
}

/** Request passed to {@link serializeResponse}. */
export interface SerializeRequest {
    /** Base metadata for the response. */
    meta: ResponseMeta;
    /** Projected items. */
    items: readonly OutputItem[];
    /** Column order for CSV and table output. */
    columns: readonly string[];
    /** Output format. */
    format: OutputFormat;
    /** Whether JSON output is indented. */
    pretty: boolean;
    /** Maximum output characters. */
    maxChars: number;
    /** Optional maximum number of items. */
    maxItems?: number | undefined;
}

/**
 * Serializes a response, applying `maxItems` and `maxChars` at item
 * boundaries so the structured formats stay valid.
 *
 * @param request - Response metadata, items, format, and limits.
 * @returns Serialized output that fits the character limit when possible.
 */
export function serializeResponse(request: SerializeRequest): string {
    const { meta, items, columns, format, pretty, maxChars, maxItems } = request;
    const cap = maxItems === undefined ? items.length : Math.min(items.length, maxItems);
    const build = (count: number): string => {
        const omitted = items.length - count;
        const builtMeta: ResponseMeta = {
            ...meta,
            returned: count,
            truncated: omitted > 0,
            omitted,
        };
        return serialize(format, builtMeta, items.slice(0, count), columns, pretty);
    };

    let text = build(cap);
    if (text.length <= maxChars) return text;

    let low = 0;
    let high = cap;
    while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (build(mid).length <= maxChars) low = mid;
        else high = mid - 1;
    }
    text = build(low);
    if (text.length <= maxChars) return text;
    return `${text.slice(0, Math.max(0, maxChars - TRUNCATION_RESERVE_CHARS))}${TRUNCATION_MARKER}`;
}
