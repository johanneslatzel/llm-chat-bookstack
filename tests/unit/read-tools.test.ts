import { describe, it, expect, vi } from 'vitest';
import { ResultStatus } from '@johannes.latzel/llm-chat-tool';
import { BookstackSearchTool } from '../../src/tools/search.js';
import { BookstackListTool } from '../../src/tools/list.js';
import { BookstackGetTool } from '../../src/tools/get.js';
import { BookstackCreateTool } from '../../src/tools/create.js';
import { TOOL_CONFIG, expectError, fakeClient, run } from '../helper/tools.js';

describe('read output control', () => {
    it('defaults bookstack_list to summary view and jsonl', async () => {
        const result = await run(new BookstackListTool(fakeClient(), TOOL_CONFIG), {
            entity: 'book',
        });
        expect(result.status).toBe(ResultStatus.Success);
        const lines = result.result.split('\n');
        expect(JSON.parse(lines[0]!)).toEqual({
            _meta: {
                entity: 'book',
                count: 100,
                offset: 0,
                total: 1,
                returned: 1,
                truncated: false,
                omitted: 0,
            },
        });
        expect(JSON.parse(lines[1]!)).toEqual({
            id: 1,
            name: 'Alpha',
        });
        expect(result.result).not.toContain('description_html');
    });

    it('supports fields, omit, json and pretty on list', async () => {
        const result = await run(new BookstackListTool(fakeClient(), TOOL_CONFIG), {
            entity: 'book',
            view: 'full',
            fields: ['id', 'name', 'description_html'],
            omit: ['description_html'],
            format: 'json',
            pretty: true,
        });
        expect(result.result).toContain('\n  ');
        expect(JSON.parse(result.result)).toMatchObject({
            items: [{ id: 1, name: 'Alpha' }],
        });
    });

    it('supports csv and table on list', async () => {
        const csv = await run(new BookstackListTool(fakeClient(), TOOL_CONFIG), {
            entity: 'book',
            fields: ['id', 'name'],
            format: 'csv',
        });
        expect(csv.result).toContain('id,name');
        expect(csv.result).toContain('1,Alpha');
        const table = await run(new BookstackListTool(fakeClient(), TOOL_CONFIG), {
            entity: 'book',
            fields: ['id', 'name'],
            format: 'table',
        });
        expect(table.result).toContain('| id | name |');
        expect(table.result).toContain('| 1 | Alpha |');
    });

    it('honors max_items on list', async () => {
        const client = fakeClient({
            list: vi.fn(async () => ({
                data: [
                    { id: 1, name: 'A', slug: 'a' },
                    { id: 2, name: 'B', slug: 'b' },
                ],
                total: 2,
            })),
        });
        const result = await run(new BookstackListTool(client, TOOL_CONFIG), {
            entity: 'book',
            max_items: 1,
        });
        const parsed = JSON.parse(result.result.split('\n')[0]!);
        expect(parsed._meta.returned).toBe(1);
        expect(parsed._meta.truncated).toBe(true);
        expect(parsed._meta.omitted).toBe(1);
    });

    it('returns the raw response for view=raw', async () => {
        const result = await run(new BookstackListTool(fakeClient(), TOOL_CONFIG), {
            entity: 'book',
            view: 'raw',
        });
        expect(result.result).toContain('"description_html"');
        expect(result.result).not.toContain('_meta');
    });

    it('handles a response without data or total', async () => {
        const client = fakeClient({ list: vi.fn(async () => ({})) });
        const result = await run(new BookstackListTool(client, TOOL_CONFIG), {
            entity: 'book',
        });
        const lines = result.result.split('\n');
        expect(JSON.parse(lines[0]!)._meta.total).toBe(0);
        expect(lines).toHaveLength(1);
    });

    it('filters malformed rows out of the response', async () => {
        const client = fakeClient({
            list: vi.fn(async () => ({ data: [null, [], { id: 1, name: 'A' }], total: 3 })),
        });
        const result = await run(new BookstackListTool(client, TOOL_CONFIG), {
            entity: 'book',
        });
        const lines = result.result.split('\n');
        expect(JSON.parse(lines[0]!)._meta.total).toBe(3);
        expect(lines).toHaveLength(2);
        expect(JSON.parse(lines[1]!)).toEqual({ id: 1, name: 'A' });
    });

    it('defaults bookstack_search to summary view and jsonl', async () => {
        const result = await run(new BookstackSearchTool(fakeClient(), TOOL_CONFIG), {
            query: 'cats',
        });
        const lines = result.result.split('\n');
        expect(JSON.parse(lines[0]!)).toEqual({
            _meta: {
                query: 'cats',
                page: 1,
                count: 20,
                total: 1,
                preview_chars: 200,
                returned: 1,
                truncated: false,
                omitted: 0,
            },
        });
        expect(JSON.parse(lines[1]!)).toEqual({
            id: 1,
            name: 'P',
            type: 'page',
            preview: 'x',
        });
        expect(result.result).not.toContain('preview_html');
    });

    it('adds type filters to the search query and metadata', async () => {
        const client = fakeClient();
        const result = await run(new BookstackSearchTool(client, TOOL_CONFIG), {
            query: 'cats',
            types: ['page', 'book', 'page', 'chapter', 'chapter', 'book'],
            page: 2,
            count: 5,
        });
        const meta = JSON.parse(result.result.split('\n')[0]!)._meta;
        expect(meta).toMatchObject({ types: 'page|book|chapter', page: 2, count: 5 });
        expect(client.search).toHaveBeenCalledWith('cats {type:page|book|chapter}', {
            page: 2,
            count: 5,
        });
    });

    it('supports raw search output', async () => {
        const result = await run(new BookstackSearchTool(fakeClient(), TOOL_CONFIG), {
            query: 'cats',
            view: 'raw',
        });
        expect(result.result).toContain('preview_html');
        expect(result.result).not.toContain('_meta');
    });

    it('defaults bookstack_get to full view and json', async () => {
        const result = await run(new BookstackGetTool(fakeClient(), TOOL_CONFIG), {
            entity: 'page',
            id: 1,
        });
        const parsed = JSON.parse(result.result);
        expect(parsed.meta).toEqual({
            entity: 'page',
            id: 1,
            total: 1,
            returned: 1,
            truncated: false,
            omitted: 0,
        });
        expect(parsed.items[0]).toMatchObject({ html: '<p>x</p>', markdown: '# x' });
    });

    it('supports summary, fields and omit on get', async () => {
        const summary = await run(new BookstackGetTool(fakeClient(), TOOL_CONFIG), {
            entity: 'page',
            id: 1,
            view: 'summary',
        });
        expect(JSON.parse(summary.result).items[0]).toEqual({ id: 1, name: 'page' });

        const projected = await run(new BookstackGetTool(fakeClient(), TOOL_CONFIG), {
            entity: 'page',
            id: 1,
            fields: ['id', 'name', 'html', 'markdown'],
            omit: ['html'],
            format: 'jsonl',
        });
        const lines = projected.result.split('\n');
        expect(JSON.parse(lines[1]!)).toEqual({ id: 1, name: 'page', markdown: '# x' });
    });

    it('supports raw get output', async () => {
        const result = await run(new BookstackGetTool(fakeClient(), TOOL_CONFIG), {
            entity: 'page',
            id: 1,
            view: 'raw',
        });
        expect(result.result).toContain('raw_html');
        expect(result.result).not.toContain('_meta');
    });

    it('rejects invalid output arguments', async () => {
        const list = new BookstackListTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(list, { entity: 'book', view: 'detail' }), 'view');
        expectError(await run(list, { entity: 'book', format: 'yaml' }), 'format');
        expectError(await run(list, { entity: 'book', fields: 'id' }), 'array');
        expectError(await run(list, { entity: 'book', fields: [] }), 'at least one');
        expectError(await run(list, { entity: 'book', omit: [1] }), 'non-empty strings');
        expectError(await run(list, { entity: 'book', pretty: 'true' }), 'boolean');
        expectError(await run(list, { entity: 'book', max_items: 0 }), 'positive');
        const get = new BookstackGetTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(get, { entity: 'page', id: 1, view: 'detail' }), 'view');
        const search = new BookstackSearchTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(search, { query: 'x', format: 'yaml' }), 'format');
    });

    it('normalizes singular aliases for plural arrays', async () => {
        const listClient = fakeClient();
        await run(new BookstackListTool(listClient, TOOL_CONFIG), {
            entity: 'book',
            filter: 'name:like=%x%',
        });
        expect(listClient.list).toHaveBeenCalledWith(
            'book',
            expect.objectContaining({ filters: ['name:like=%x%'] }),
        );

        const searchClient = fakeClient();
        await run(new BookstackSearchTool(searchClient, TOOL_CONFIG), {
            query: 'cats',
            type: 'page',
        });
        expect(searchClient.search).toHaveBeenCalledWith('cats {type:page}', {
            page: undefined,
            count: undefined,
        });

        const getResult = await run(new BookstackGetTool(fakeClient(), TOOL_CONFIG), {
            entity: 'page',
            id: 1,
            field: ['id', 'name'],
            omitted: ['name'],
        });
        expect(JSON.parse(getResult.result).items[0]).toEqual({ id: 1 });
    });

    it('normalizes singular tag and book aliases for writes', async () => {
        const client = fakeClient();
        const tool = new BookstackCreateTool(client, TOOL_CONFIG);
        await run(tool, {
            entity: 'shelf',
            name: 'S',
            book: 3,
        });
        expect(client.create).toHaveBeenCalledWith('shelf', { name: 'S', books: [3] });

        const tagged = fakeClient();
        await run(new BookstackCreateTool(tagged, TOOL_CONFIG), {
            entity: 'book',
            name: 'B',
            tag: { name: 'A', value: 'B' },
        });
        expect(tagged.create).toHaveBeenCalledWith('book', {
            name: 'B',
            tags: [{ name: 'A', value: 'B' }],
        });
    });

    it('returns a raw string success unchanged', async () => {
        const client = fakeClient({
            create: vi.fn(async () => 'raw text' as unknown as Record<string, unknown>),
        });
        const result = await run(new BookstackCreateTool(client, TOOL_CONFIG), {
            entity: 'book',
            name: 'B',
        });
        expect(result.result).toBe('raw text');
    });

    it('truncates long raw success output through the character cap', async () => {
        const client = fakeClient({
            create: vi.fn(async () => ({ value: 'x'.repeat(100) })),
        });
        const result = await run(
            new BookstackCreateTool(client, { maxChars: 20, maxExportChars: 20 }),
            {
                entity: 'book',
                name: 'B',
            },
        );
        expect(result.result).toContain('[truncated]');
    });
});

describe('read tools', () => {
    it('search supports type filters', async () => {
        const client = fakeClient();
        const tool = new BookstackSearchTool(client, TOOL_CONFIG);
        expect((await run(tool, { query: 'cats' })).status).toBe(ResultStatus.Success);
        expect(
            (await run(tool, { query: 'cats', types: ['book', 'page'], page: 2, count: 5 })).status,
        ).toBe(ResultStatus.Success);
        expect(client.search).toHaveBeenNthCalledWith(2, 'cats {type:book|page}', {
            page: 2,
            count: 5,
        });
    });

    it('search rejects bad input', async () => {
        const tool = new BookstackSearchTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { query: ' ' }), 'query');
        expectError(await run(tool, { query: 'x', types: 'page' }), 'array');
        expectError(await run(tool, { query: 'x', types: [] }), 'at least one');
        expectError(await run(tool, { query: 'x', types: ['shelf'] }), 'book, chapter, page');
        expectError(await run(tool, { query: 'x', page: 0 }), 'page');
        expectError(await run(tool, { query: 'x', count: 0 }), 'count');
        expectError(await run(tool, { query: 'x', count: 101 }), 'at most 100');
    });

    it('list passes pagination and filters', async () => {
        const client = fakeClient();
        const tool = new BookstackListTool(client, TOOL_CONFIG);
        const result = await run(tool, {
            entity: 'book',
            count: 10,
            offset: 2,
            sort: '-name',
            filters: ['name:like=%x%', 'id:gt=2', 'name:like=%x%'],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.list).toHaveBeenCalledWith('book', {
            count: 10,
            offset: 2,
            sort: '-name',
            filters: ['name:like=%x%', 'id:gt=2'],
        });
    });

    it('list works without optional params', async () => {
        const client = fakeClient();
        const tool = new BookstackListTool(client, TOOL_CONFIG);
        expect((await run(tool, { entity: 'book' })).status).toBe(ResultStatus.Success);
        expect(client.list).toHaveBeenCalledWith('book', {
            count: undefined,
            offset: undefined,
            sort: undefined,
            filters: undefined,
        });
    });

    it('list rejects bad input', async () => {
        const tool = new BookstackListTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { entity: 'nope' }), 'entity');
        expectError(await run(tool, { entity: 'book', count: 501 }), 'at most 500');
        expectError(await run(tool, { entity: 'book', offset: -1 }), 'offset');
        expectError(await run(tool, { entity: 'book', sort: ' ' }), 'sort');
        expectError(await run(tool, { entity: 'book', filters: 'name' }), 'array');
        expectError(await run(tool, { entity: 'book', filters: [] }), 'at least one');
        expectError(await run(tool, { entity: 'book', filters: [' '] }), 'non-empty');
    });

    it('get returns one entity and rejects bad ids', async () => {
        const tool = new BookstackGetTool(fakeClient(), TOOL_CONFIG);
        expect((await run(tool, { entity: 'page', id: 1 })).status).toBe(ResultStatus.Success);
        expectError(await run(tool, { entity: 'nope', id: 1 }), 'entity');
        expectError(await run(tool, { entity: 'page', id: 0 }), 'id');
    });
});
