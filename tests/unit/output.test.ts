import { describe, it, expect } from 'vitest';
import {
    OutputFormat,
    OutputView,
    parseBoolean,
    parseFieldList,
    parseOutputFormat,
    parseView,
    projectItems,
    serializeResponse,
    SUMMARY_FIELDS,
} from '../../src/tools/output.js';
import type { OutputItem, ResponseMeta } from '../../src/tools/output.js';

const META: ResponseMeta = { entity: 'book', total: 3 };

function serialize(
    items: OutputItem[],
    columns: string[],
    format: OutputFormat,
    overrides: Partial<{
        pretty: boolean;
        maxChars: number;
        maxItems: number;
    }> = {},
): string {
    return serializeResponse({
        meta: META,
        items,
        columns,
        format,
        pretty: overrides.pretty ?? false,
        maxChars: overrides.maxChars ?? 10000,
        ...(overrides.maxItems === undefined ? {} : { maxItems: overrides.maxItems }),
    });
}

describe('parseView', () => {
    it('uses the fallback and accepts every view', () => {
        expect(parseView(undefined, OutputView.Summary)).toBe(OutputView.Summary);
        expect(parseView(OutputView.Summary, OutputView.Full)).toBe(OutputView.Summary);
        expect(parseView(OutputView.Full, OutputView.Summary)).toBe(OutputView.Full);
        expect(parseView(OutputView.Raw, OutputView.Summary)).toBe(OutputView.Raw);
    });

    it('rejects an unknown view', () => {
        expect(() => parseView('detail', OutputView.Summary)).toThrow('view must be one of');
    });
});

describe('parseOutputFormat', () => {
    it('uses the fallback and accepts every format', () => {
        expect(parseOutputFormat(undefined, OutputFormat.Jsonl)).toBe(OutputFormat.Jsonl);
        for (const format of [
            OutputFormat.Json,
            OutputFormat.Jsonl,
            OutputFormat.Csv,
            OutputFormat.Table,
        ] as const) {
            expect(parseOutputFormat(format, OutputFormat.Json)).toBe(format);
        }
    });

    it('rejects an unknown format', () => {
        expect(() => parseOutputFormat('yaml', OutputFormat.Json)).toThrow('format must be one of');
    });
});

describe('parseFieldList', () => {
    it('returns undefined when omitted', () => {
        expect(parseFieldList(undefined, 'fields')).toBeUndefined();
    });

    it('trims and deduplicates fields', () => {
        expect(parseFieldList([' id ', 'name', 'id'], 'fields')).toEqual(['id', 'name']);
    });

    it('rejects non-arrays, empty arrays and empty entries', () => {
        expect(() => parseFieldList('id', 'fields')).toThrow('array');
        expect(() => parseFieldList([], 'fields')).toThrow('at least one');
        expect(() => parseFieldList([1], 'fields')).toThrow('non-empty strings');
        expect(() => parseFieldList([' '], 'fields')).toThrow('non-empty strings');
    });
});

describe('parseBoolean', () => {
    it('uses the fallback and accepts booleans', () => {
        expect(parseBoolean(undefined, 'pretty', false)).toBe(false);
        expect(parseBoolean(true, 'pretty', false)).toBe(true);
        expect(parseBoolean(false, 'pretty', true)).toBe(false);
    });

    it('rejects non-booleans', () => {
        expect(() => parseBoolean('true', 'pretty', false)).toThrow('boolean');
    });
});

describe('projectItems', () => {
    it('projects the summary preset and drops missing fields', () => {
        const projection = projectItems(
            [
                { id: 1, name: 'Alpha', slug: 'alpha', updated_at: 'u', extra: 'x' },
                { id: 2, name: 'Beta' },
            ],
            OutputView.Summary,
            SUMMARY_FIELDS.book,
            undefined,
            undefined,
        );
        expect(projection.columns).toEqual(['id', 'name']);
        expect(projection.items).toEqual([
            { id: 1, name: 'Alpha' },
            { id: 2, name: 'Beta' },
        ]);
    });

    it('lets fields override the preset and applies omit', () => {
        const projection = projectItems(
            [{ id: 1, name: 'Alpha', description: 'd' }],
            OutputView.Summary,
            SUMMARY_FIELDS.book,
            ['id', 'name', 'description'],
            ['description'],
        );
        expect(projection.columns).toEqual(['id', 'name']);
        expect(projection.items).toEqual([{ id: 1, name: 'Alpha' }]);
    });

    it('projects all keys for full view and omits selected keys', () => {
        const projection = projectItems(
            [
                { id: 1, name: 'Alpha', description: 'd' },
                { id: 2, tags: [{ name: 'a', value: 'b' }] },
            ],
            OutputView.Full,
            SUMMARY_FIELDS.book,
            undefined,
            ['description'],
        );
        expect(projection.columns).toEqual(['id', 'name', 'tags']);
        expect(projection.items).toEqual([
            { id: 1, name: 'Alpha' },
            { id: 2, tags: [{ name: 'a', value: 'b' }] },
        ]);
    });

    it('projects explicit fields in full view', () => {
        const projection = projectItems(
            [{ id: 1, name: 'Alpha', html: '<p>x</p>' }],
            OutputView.Full,
            SUMMARY_FIELDS.book,
            ['id', 'html'],
            undefined,
        );
        expect(projection.columns).toEqual(['id', 'html']);
        expect(projection.items).toEqual([{ id: 1, html: '<p>x</p>' }]);
    });
});

describe('serializeResponse', () => {
    const ITEMS: OutputItem[] = [
        { id: 1, name: 'Alpha, "Inc"\nLine', note: { nested: true }, active: true },
        { id: 2, name: 'Beta', note: null, active: false },
        { id: 3, name: 'Gamma', note: undefined, active: true },
    ];
    const COLUMNS = ['id', 'name', 'note', 'active', 'missing'];

    it('serializes compact and pretty json with metadata', () => {
        const projection = projectItems(
            [ITEMS[0]!],
            OutputView.Full,
            [],
            ['id', 'name'],
            undefined,
        );
        const compact = serialize(projection.items, projection.columns, OutputFormat.Json);
        expect(compact).not.toContain('\n  ');
        expect(JSON.parse(compact)).toEqual({
            meta: { ...META, returned: 1, truncated: false, omitted: 0 },
            items: [{ id: 1, name: ITEMS[0]!.name }],
        });

        const pretty = serialize(projection.items, ['id'], OutputFormat.Json, { pretty: true });
        expect(pretty).toContain('\n  ');
    });

    it('serializes jsonl with a metadata line', () => {
        const projection = projectItems([ITEMS[0]!], OutputView.Full, [], ['id'], undefined);
        const lines = serialize(projection.items, projection.columns, OutputFormat.Jsonl).split(
            '\n',
        );
        expect(lines).toHaveLength(2);
        expect(JSON.parse(lines[0]!)).toEqual({
            _meta: { ...META, returned: 1, truncated: false, omitted: 0 },
        });
        expect(JSON.parse(lines[1]!)).toEqual({ id: 1 });
    });

    it('serializes csv with quoting for commas, quotes and newlines', () => {
        const csv = serialize(ITEMS, COLUMNS, OutputFormat.Csv);
        const lines = csv.split('\n');
        expect(lines[0]).toContain('# meta:');
        expect(lines[1]).toBe('id,name,note,active,missing');
        expect(csv).toContain('"Alpha, ""Inc""');
        expect(csv).toContain('{""nested"":true}');
        expect(csv).toContain(',true,');
        expect(csv).toContain(',false,');
    });

    it('serializes csv and table without columns', () => {
        const csv = serialize([], [], OutputFormat.Csv);
        expect(csv.split('\n')).toHaveLength(1);
        const table = serialize([], [], OutputFormat.Table);
        expect(table).toContain('meta:');
        expect(table).not.toContain('|');
    });

    it('serializes a markdown table and escapes pipes and newlines', () => {
        const table = serialize([ITEMS[0]!], ['id', 'name', 'note'], OutputFormat.Table);
        const lines = table.split('\n');
        expect(lines[0]).toContain('meta:');
        expect(lines[2]).toBe('| id | name | note |');
        expect(lines[3]).toBe('| --- | --- | --- |');
        expect(lines[4]).toContain('Alpha, "Inc" Line');
        expect(table).toContain('{"nested":true}');
    });

    it('escapes pipes and carriage returns in table cells', () => {
        const table = serialize([{ name: 'A|B\r\nC' }], ['name'], OutputFormat.Table);
        expect(table).toContain('A\\|B C');
    });

    it('applies maxItems and reports the omitted count', () => {
        const text = serialize(ITEMS, ['id'], OutputFormat.Json, { maxItems: 2 });
        const parsed = JSON.parse(text);
        expect(parsed.meta).toEqual({
            ...META,
            returned: 2,
            truncated: true,
            omitted: 1,
        });
        expect(parsed.items).toHaveLength(2);
    });

    it('does not truncate when maxItems exceeds the item count', () => {
        const parsed = JSON.parse(serialize(ITEMS, ['id'], OutputFormat.Json, { maxItems: 10 }));
        expect(parsed.meta.returned).toBe(3);
        expect(parsed.meta.truncated).toBe(false);
    });

    it('cuts at an item boundary when maxChars is too small', () => {
        const twoItems = serialize(ITEMS, ['id'], OutputFormat.Json, { maxItems: 2 });
        const text = serialize(ITEMS, ['id'], OutputFormat.Json, { maxChars: twoItems.length - 1 });
        const parsed = JSON.parse(text);
        expect(parsed.items).toHaveLength(1);
        expect(parsed.meta.truncated).toBe(true);
        expect(parsed.meta.omitted).toBe(2);
        expect(text.length).toBeLessThanOrEqual(twoItems.length - 1);
    });

    it('falls back to a marker when even an empty response is too large', () => {
        const text = serialize(ITEMS, ['id'], OutputFormat.Json, { maxChars: 5 });
        expect(text).toContain('... [truncated]');
    });
});
