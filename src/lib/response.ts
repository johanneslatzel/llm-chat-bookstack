import type { JsonObject } from '@johannes.latzel/bookstack-client';
import {
    OutputFormat,
    OutputView,
    parseBoolean,
    parseFieldList,
    parseOutputFormat,
    parseView,
} from './output.js';
import type { OutputItem } from './output.js';

/** True for a plain object. */
export function isRecord(value: unknown): value is Record<string, unknown> {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Extracts the data rows from a BookStack list or search response. */
export function responseItems(response: JsonObject): OutputItem[] {
    const data = response['data'];
    return Array.isArray(data) ? data.filter(isRecord) : [];
}

/** Reads the BookStack total, falling back to the fetched row count. */
export function responseTotal(response: JsonObject, fallback: number): number {
    const total = response['total'];
    return typeof total === 'number' ? total : fallback;
}

/** Parsed output controls shared by the read tools. */
export interface OutputArguments {
    view: OutputView;
    fields: string[] | undefined;
    omit: string[] | undefined;
    format: OutputFormat;
    pretty: boolean;
}

/** Parses the output controls shared by the read tools. */
export function outputArguments(
    args: Record<string, unknown>,
    defaultView: OutputView,
    defaultFormat: OutputFormat,
): OutputArguments {
    return {
        view: parseView(args.view, defaultView),
        fields: parseFieldList(args.fields, 'fields'),
        omit: parseFieldList(args.omit, 'omit'),
        format: parseOutputFormat(args.format, defaultFormat),
        pretty: parseBoolean(args.pretty, 'pretty', false),
    };
}
