import { PropertyType, ToolParameterProperty } from '@johannes.latzel/llm-chat-tool';
import { Entity, ExportFormat } from '@johannes.latzel/bookstack-client';
import { isRecord } from './response.js';

/** Tag schema accepted by BookStack create and update endpoints. */
export function tagProperty(description: string): ToolParameterProperty {
    const tag = ToolParameterProperty.object('A BookStack tag.')
        .addProperty('name', ToolParameterProperty.string('Tag name.'))
        .addProperty('value', ToolParameterProperty.string('Tag value.'))
        .addProperty('order', ToolParameterProperty.integer('Optional display order.'))
        .setRequired('name', 'value')
        .build();
    return ToolParameterProperty.array(description, tag).accepts('tag');
}

/** Array of book ids used by shelf create and update. */
export function booksProperty(): ToolParameterProperty {
    return ToolParameterProperty.array(
        'Ordered book ids.',
        ToolParameterProperty.integer('Book id.'),
    ).accepts('book');
}

/** Parses a singular entity name. */
export function parseEntity(raw: unknown): Entity {
    switch (raw) {
        case Entity.Book:
            return Entity.Book;
        case Entity.Chapter:
            return Entity.Chapter;
        case Entity.Page:
            return Entity.Page;
        case Entity.Shelf:
            return Entity.Shelf;
        default:
            throw new Error('entity must be one of: book, chapter, page, shelf');
    }
}

/** Parses an export format. */
export function parseExportFormat(raw: unknown): ExportFormat {
    switch (raw) {
        case ExportFormat.Html:
            return ExportFormat.Html;
        case ExportFormat.Plaintext:
            return ExportFormat.Plaintext;
        case ExportFormat.Markdown:
            return ExportFormat.Markdown;
        case ExportFormat.Pdf:
            return ExportFormat.Pdf;
        case ExportFormat.Zip:
            return ExportFormat.Zip;
        default:
            throw new Error('format must be one of: html, plaintext, markdown, pdf, zip');
    }
}

/** Requires a non-empty string. */
export function requireString(raw: unknown, name: string): string {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
        throw new Error(`${name} must be a non-empty string`);
    }
    return raw.trim();
}

/** Requires a non-empty string and preserves its exact whitespace. */
export function requireExactString(raw: unknown, name: string): string {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
        throw new Error(`${name} must be a non-empty string`);
    }
    return raw;
}

/** Requires a positive integer id. */
export function requireId(raw: unknown, name: string): number {
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0) {
        throw new Error(`${name} must be a positive integer`);
    }
    return raw;
}

/** Parses an optional positive integer. */
export function optionalPositiveInt(raw: unknown, name: string): number | undefined {
    if (raw === undefined) return undefined;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw <= 0) {
        throw new Error(`${name} must be a positive integer`);
    }
    return raw;
}

/** Parses an optional non-negative integer. */
export function optionalNonNegativeInt(raw: unknown, name: string): number | undefined {
    if (raw === undefined) return undefined;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
        throw new Error(`${name} must be a non-negative integer`);
    }
    return raw;
}

/** Converts the tool tags argument into BookStack's tag array. */
export function buildTags(raw: unknown): Record<string, unknown>[] | undefined {
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw)) throw new Error('tags must be an array');
    return raw.map((entry, index) => {
        if (!isRecord(entry)) {
            throw new Error(`tags[${index}] must be an object`);
        }
        const tag = entry;
        const name = requireString(tag.name, `tags[${index}].name`);
        const value = requireString(tag.value, `tags[${index}].value`);
        const order = tag.order;
        if (order !== undefined && (typeof order !== 'number' || !Number.isInteger(order))) {
            throw new Error(`tags[${index}].order must be an integer`);
        }
        return order === undefined ? { name, value } : { name, value, order };
    });
}

/** Copies the provided fields from args into a payload. */
export function pickFields(
    args: Record<string, unknown>,
    fields: readonly string[],
): Record<string, unknown> {
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
        if (args[field] !== undefined) payload[field] = args[field];
    }
    if (args.tags !== undefined) payload.tags = buildTags(args.tags);
    return payload;
}

/** True when the payload has at least one key. */
export function hasFields(payload: Record<string, unknown>): boolean {
    return Object.keys(payload).length > 0;
}

/** Reusable optional string property. */
export function optionalString(description: string): ToolParameterProperty {
    return ToolParameterProperty.string(description);
}

/** Reusable optional integer property. */
export function optionalInteger(description: string): ToolParameterProperty {
    return new ToolParameterProperty(description, PropertyType.Integer);
}

/** Reusable string-array property. */
export function stringListProperty(
    description: string,
    itemDescription: string,
): ToolParameterProperty {
    return ToolParameterProperty.array(description, ToolParameterProperty.string(itemDescription));
}

/** Reusable field-name array property. */
export function fieldListProperty(description: string): ToolParameterProperty {
    return stringListProperty(description, 'Field name.');
}

/** Output-control properties shared by the read tools. */
export function readOutputProperties(): Record<string, ToolParameterProperty> {
    return {
        view: ToolParameterProperty.string(
            'Output view: summary (preset fields), full (all fields), or raw (original BookStack response).',
        ),
        fields: fieldListProperty(
            'Only include these top-level fields. Overrides the view preset.',
        ).accepts('field'),
        omit: fieldListProperty('Exclude these top-level fields.').accepts('omitted'),
        format: ToolParameterProperty.string('Output format: json, jsonl, csv, or table.'),
        pretty: ToolParameterProperty.boolean('Indent JSON output.'),
    };
}
