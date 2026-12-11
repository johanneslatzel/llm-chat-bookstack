import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResultStatus } from '@johannes.latzel/llm-chat-tool';
import { BookstackPageReadTool } from '../../src/tools/page-read.js';
import { BookstackPageOutlineTool } from '../../src/tools/outline.js';
import { BookstackRecentChangesTool } from '../../src/tools/recent-changes.js';
import { BookstackPageEditTool } from '../../src/tools/page-edit.js';
import { BookstackPageAppendTool } from '../../src/tools/page-append.js';
import { TOOL_CONFIG, expectError, fakeClient, run } from '../helper/tools.js';

const PAGE = {
    id: 12,
    name: 'Page',
    editor: 'markdown',
    markdown: '# Title\n\nBody',
    raw_html: '<h1>Title</h1><p>Body</p>',
    html: '<h1>Title</h1><p>Body</p>',
    updated_at: '2026-12-01T10:00:00.000000Z',
    revision_count: 7,
};

function pageClient(detail: Record<string, unknown> = PAGE) {
    return fakeClient({ getPageDetail: vi.fn(async () => detail) });
}

const WYSIWYG = {
    id: 13,
    name: 'Visual',
    editor: 'wysiwyg',
    raw_html: '<h1>Visual</h1>',
    html: '<h1>Visual</h1>',
    updated_at: '2026-12-01T10:00:00.000000Z',
    revision_count: 3,
};

afterEach(() => {
    vi.useRealTimers();
});

describe('bookstack_page_read', () => {
    it('reads markdown with character and line metadata', async () => {
        const result = await run(new BookstackPageReadTool(pageClient(), TOOL_CONFIG), { id: 12 });
        expect(result.status).toBe(ResultStatus.Success);
        expect(result.result).toContain(
            '--- page 12 "Page" (markdown, chars 0-13 of 13, lines 1-3 of 3) ---',
        );
        expect(result.result).toContain('# Title\n\nBody');
        expect(result.result).not.toContain('TRUNCATED');
    });

    it('continues from an offset', async () => {
        const result = await run(new BookstackPageReadTool(pageClient(), TOOL_CONFIG), {
            id: 12,
            offset: 2,
            limit: 5,
        });
        expect(result.result).toContain('chars 2-7 of 13');
        expect(result.result).toContain('TRUNCATED: continue with offset=7');
    });

    it('supports raw, html and text formats', async () => {
        const client = pageClient();
        const tool = new BookstackPageReadTool(client, TOOL_CONFIG);
        expect((await run(tool, { id: 12, format: 'raw' })).result).toContain('raw_html');
        expect((await run(tool, { id: 12, format: 'html' })).result).toContain('<p>Body</p>');
        expect((await run(tool, { id: 12, format: 'text' })).result).toContain('Title Body');
    });

    it('falls back to stored HTML and marks it', async () => {
        const result = await run(
            new BookstackPageReadTool(
                fakeClient({ getPageDetail: vi.fn(async () => WYSIWYG) }),
                TOOL_CONFIG,
            ),
            { id: 13 },
        );
        expect(result.result).toContain('(raw_html, fallback, chars 0-15 of 15');
        expect(result.result).toContain('<h1>Visual</h1>');
    });

    it('caps the requested limit at the configured maximum', async () => {
        const result = await run(
            new BookstackPageReadTool(pageClient(), { maxChars: 5, maxExportChars: 5 }),
            {
                id: 12,
                limit: 100,
            },
        );
        expect(result.result).toContain('chars 0-5 of 13');
        expect(result.result).toContain('offset=5');
    });

    it('handles empty content and invalid arguments', async () => {
        const empty = await run(
            new BookstackPageReadTool(
                fakeClient({ getPageDetail: vi.fn(async () => ({})) }),
                TOOL_CONFIG,
            ),
            { id: 1 },
        );
        expect(empty.result).toContain('chars 0-0 of 0');
        const tool = new BookstackPageReadTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { id: 0 }), 'id');
        expectError(await run(tool, { id: 1, format: 'yaml' }), 'format');
        expectError(await run(tool, { id: 1, format: 42 }), 'format');
        expectError(await run(tool, { id: 1, offset: -1 }), 'offset');
        expectError(await run(tool, { id: 1, limit: 0 }), 'limit');
    });
});

describe('bookstack_page_outline', () => {
    it('returns headings with offsets and section sizes', async () => {
        const result = await run(new BookstackPageOutlineTool(pageClient(), TOOL_CONFIG), {
            id: 12,
        });
        const parsed = JSON.parse(result.result);
        expect(parsed.meta).toMatchObject({
            id: 12,
            name: 'Page',
            format: 'markdown',
            headings: 1,
        });
        expect(parsed.items[0]).toMatchObject({ level: 1, text: 'Title', offset: 0, line: 1 });
    });

    it('returns empty items when the page has no headings', async () => {
        const plain = { ...PAGE, markdown: 'plain text', raw_html: '<p>plain</p>' };
        const result = await run(
            new BookstackPageOutlineTool(
                fakeClient({ getPageDetail: vi.fn(async () => plain) }),
                TOOL_CONFIG,
            ),
            { id: 12 },
        );
        expect(JSON.parse(result.result)).toMatchObject({
            meta: { headings: 0 },
            items: [],
        });
    });

    it('rejects invalid ids', async () => {
        expectError(
            await run(new BookstackPageOutlineTool(fakeClient(), TOOL_CONFIG), { id: 0 }),
            'id',
        );
    });
});

describe('bookstack_recent_changes', () => {
    const rows: Record<string, Array<Record<string, unknown>>> = {
        page: [
            { id: 1, name: 'Fresh', updated_at: '2026-12-04T12:00:00Z', book_id: 2 },
            { id: 2, name: 'Old', updated_at: '2026-10-01T12:00:00Z', book_id: 2 },
            { id: 3, name: 'Invalid', updated_at: 'not-a-date', book_id: 2 },
            { id: 5, name: 'NoDate', book_id: 2 },
        ],
        book: [{ id: 4, name: 'Book', updated_at: '2026-12-03T12:00:00Z' }],
        chapter: [],
        shelf: [],
    };

    function client() {
        return fakeClient({
            list: vi.fn(async (entity: string) => {
                const data = rows[entity] ?? [];
                return { data, total: data.length };
            }),
        });
    }

    it('defaults to pages in the last 30 days', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
        const result = await run(new BookstackRecentChangesTool(client(), TOOL_CONFIG), {});
        const lines = result.result.split('\n');
        expect(JSON.parse(lines[0]!)._meta).toMatchObject({
            types: 'page',
            days: 30,
            total: 1,
        });
        expect(JSON.parse(lines[1]!)).toMatchObject({ type: 'page', id: 1, name: 'Fresh' });
        expect(result.result).not.toContain('Old');
    });

    it('merges types, deduplicates and sorts newest first', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
        const result = await run(new BookstackRecentChangesTool(client(), TOOL_CONFIG), {
            types: ['page', 'book', 'page'],
            days: 10,
            limit: 5,
        });
        const lines = result.result.split('\n');
        expect(JSON.parse(lines[0]!)._meta).toMatchObject({ types: 'page|book', total: 2 });
        expect(JSON.parse(lines[1]!)).toMatchObject({ type: 'page', id: 1 });
        expect(JSON.parse(lines[2]!)).toMatchObject({ type: 'book', id: 4 });
    });

    it('supports the singular type alias and output controls', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
        const result = await run(new BookstackRecentChangesTool(client(), TOOL_CONFIG), {
            type: 'book',
            fields: ['id', 'name'],
            format: 'json',
        });
        const parsed = JSON.parse(result.result);
        expect(parsed.meta.types).toBe('book');
        expect(parsed.items).toEqual([{ id: 4, name: 'Book' }]);
    });

    it('supports raw output', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
        const result = await run(new BookstackRecentChangesTool(client(), TOOL_CONFIG), {
            view: 'raw',
        });
        const parsed = JSON.parse(result.result);
        expect(parsed.data[0]).toMatchObject({ type: 'page', id: 1 });
        expect(parsed.meta).toMatchObject({ types: 'page', days: 30 });
    });

    it('honors the limit', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
        const result = await run(new BookstackRecentChangesTool(client(), TOOL_CONFIG), {
            types: ['page', 'book'],
            limit: 1,
        });
        const lines = result.result.split('\n');
        expect(JSON.parse(lines[0]!)._meta).toMatchObject({
            returned: 1,
            truncated: true,
            omitted: 1,
        });
    });

    it('rejects invalid windows and types', async () => {
        const tool = new BookstackRecentChangesTool(client(), TOOL_CONFIG);
        expectError(await run(tool, { days: 0 }), 'days');
        expectError(await run(tool, { days: 3651 }), 'at most');
        expectError(await run(tool, { limit: 0 }), 'limit');
        expectError(await run(tool, { limit: 101 }), 'at most');
        expectError(await run(tool, { types: 'page' }), 'array');
        expectError(await run(tool, { types: [] }), 'at least one');
        expectError(await run(tool, { types: ['nope'] }), 'entity');
    });
});

describe('bookstack_page_edit', () => {
    it('replaces one match and sends only the source plus changelog', async () => {
        const client = fakeClient({
            getPageDetail: vi.fn(async () => ({ ...PAGE, markdown: 'Hello world' })),
            update: vi.fn(async () => ({ revision_count: 8 })),
        });
        const result = await run(new BookstackPageEditTool(client, TOOL_CONFIG), {
            id: 12,
            old_string: 'world',
            new_string: 'there',
            changelog: 'fix',
        });
        expect(result.result).toContain('Replaced 1 occurrence');
        expect(result.result).toContain('revision 8');
        expect(client.update).toHaveBeenCalledWith('page', 12, {
            markdown: 'Hello there',
            changelog: 'fix',
        });
    });

    it('replaces all occurrences when requested', async () => {
        const client = fakeClient({
            getPageDetail: vi.fn(async () => ({ ...PAGE, markdown: 'a a' })),
            update: vi.fn(async () => ({})),
        });
        const result = await run(new BookstackPageEditTool(client, TOOL_CONFIG), {
            id: 12,
            old_string: 'a',
            new_string: 'b',
            replace_all: true,
        });
        expect(result.result).toContain('Replaced 2 occurrences');
        expect(result.result).not.toContain('revision');
        expect(client.update).toHaveBeenCalledWith('page', 12, { markdown: 'b b' });
    });

    it('edits stored HTML for WYSIWYG pages', async () => {
        const client = fakeClient({
            getPageDetail: vi.fn(async () => ({ ...WYSIWYG })),
            update: vi.fn(async () => ({ revision_count: 4 })),
        });
        await run(new BookstackPageEditTool(client, TOOL_CONFIG), {
            id: 13,
            old_string: 'Visual',
            new_string: 'Changed',
        });
        expect(client.update).toHaveBeenCalledWith('page', 13, {
            html: '<h1>Changed</h1>',
        });
    });

    it('supports dry runs without writing', async () => {
        const client = fakeClient({
            getPageDetail: vi.fn(async () => ({ ...PAGE, markdown: 'Hello' })),
        });
        const result = await run(new BookstackPageEditTool(client, TOOL_CONFIG), {
            id: 12,
            old_string: 'Hello',
            new_string: 'Bye',
            dry_run: true,
        });
        expect(result.result).toContain('Dry run: would replace 1 occurrence');
        expect(client.update).not.toHaveBeenCalled();
        const plural = await run(
            new BookstackPageEditTool(
                fakeClient({ getPageDetail: vi.fn(async () => ({ ...PAGE, markdown: 'a a' })) }),
                TOOL_CONFIG,
            ),
            { id: 12, old_string: 'a', new_string: 'b', replace_all: true, dry_run: true },
        );
        expect(plural.result).toContain('would replace 2 occurrences');
    });

    it('rejects ambiguous, missing and no-op edits', async () => {
        const tool = new BookstackPageEditTool(
            fakeClient({ getPageDetail: vi.fn(async () => ({ ...PAGE, markdown: 'a a' })) }),
            TOOL_CONFIG,
        );
        expectError(
            await run(tool, { id: 12, old_string: 'a', new_string: 'b' }),
            'occurs 2 times',
        );
        expectError(await run(tool, { id: 12, old_string: 'zzz', new_string: 'b' }), 'not found');
        expectError(await run(tool, { id: 12, old_string: 'a', new_string: 'a' }), 'identical');
    });

    it('guards stale pages with expected_updated_at', async () => {
        const tool = new BookstackPageEditTool(
            fakeClient({ getPageDetail: vi.fn(async () => ({ ...PAGE, markdown: 'Hello' })) }),
            TOOL_CONFIG,
        );
        expectError(
            await run(tool, {
                id: 12,
                old_string: 'Hello',
                new_string: 'Bye',
                expected_updated_at: '2026-01-01T00:00:00Z',
            }),
            'updated since it was read',
        );
        const missing = new BookstackPageEditTool(
            fakeClient({ getPageDetail: vi.fn(async () => ({ name: 'P', markdown: 'Hello' })) }),
            TOOL_CONFIG,
        );
        expectError(
            await run(missing, {
                id: 12,
                old_string: 'Hello',
                new_string: 'Bye',
                expected_updated_at: '2026-01-01T00:00:00Z',
            }),
            'missing',
        );
        expect(
            (
                await run(tool, {
                    id: 12,
                    old_string: 'Hello',
                    new_string: 'Bye',
                    expected_updated_at: PAGE.updated_at,
                })
            ).status,
        ).toBe(ResultStatus.Success);
    });

    it('preserves exact whitespace in old_string', async () => {
        const client = fakeClient({
            getPageDetail: vi.fn(async () => ({ name: 'P', markdown: '  foo\nbar' })),
            update: vi.fn(async () => ({ revision_count: 10 })),
        });
        const result = await run(new BookstackPageEditTool(client, TOOL_CONFIG), {
            id: 12,
            old_string: '  foo\n',
            new_string: '  baz\n',
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.update).toHaveBeenCalledWith('page', 12, { markdown: '  baz\nbar' });
    });

    it('validates arguments', async () => {
        const tool = new BookstackPageEditTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { id: 0, old_string: 'a', new_string: 'b' }), 'id');
        expectError(await run(tool, { id: 1, old_string: ' ', new_string: 'b' }), 'old_string');
        expectError(await run(tool, { id: 1, old_string: 'a' }), 'new_string');
        expectError(
            await run(tool, {
                id: 1,
                old_string: 'a',
                new_string: 'b',
                changelog: 'x'.repeat(181),
            }),
            'changelog',
        );
        expectError(
            await run(tool, { id: 1, old_string: 'a', new_string: 'b', replace_all: 'yes' }),
            'boolean',
        );
    });
});

describe('bookstack_page_append', () => {
    function editClient(detail: Record<string, unknown> = { ...PAGE, markdown: '# One\n\nA' }) {
        return fakeClient({
            getPageDetail: vi.fn(async () => detail),
            update: vi.fn(async () => ({ revision_count: 9 })),
        });
    }

    it('appends to the end of a page', async () => {
        const client = editClient();
        const result = await run(new BookstackPageAppendTool(client, TOOL_CONFIG), {
            id: 12,
            content: 'New',
            changelog: 'add',
        });
        expect(result.result).toContain('the end of the page');
        expect(result.result).toContain('revision 9');
        expect(client.update).toHaveBeenCalledWith('page', 12, {
            markdown: '# One\n\nA\n\nNew\n',
            changelog: 'add',
        });
    });

    it('prepends to the start of a page', async () => {
        const client = editClient();
        const result = await run(new BookstackPageAppendTool(client, TOOL_CONFIG), {
            id: 12,
            content: 'First',
            position: 'start',
        });
        expect(result.result).toContain('the start of the page');
        expect(client.update).toHaveBeenCalledWith('page', 12, {
            markdown: 'First\n\n# One\n\nA\n',
        });
    });

    it('inserts at section boundaries', async () => {
        const client = editClient({
            ...PAGE,
            markdown: '# One\n\nA\n\n## Two\n\nB',
        });
        const tool = new BookstackPageAppendTool(client, TOOL_CONFIG);
        const end = await run(tool, { id: 12, content: 'End', section: 'One' });
        expect(end.result).toContain('the end of section "One"');
        expect(client.update).toHaveBeenLastCalledWith('page', 12, {
            markdown: '# One\n\nA\n\nEnd\n\n## Two\n\nB\n',
        });
        const start = await run(tool, {
            id: 12,
            content: 'Start',
            section: 'One',
            position: 'start',
        });
        expect(start.result).toContain('the start of section "One"');
        expect(client.update).toHaveBeenLastCalledWith('page', 12, {
            markdown: '# One\n\nStart\n\nA\n\n## Two\n\nB\n',
        });
    });

    it('edits stored HTML for WYSIWYG pages', async () => {
        const client = editClient({ ...WYSIWYG });
        const result = await run(new BookstackPageAppendTool(client, TOOL_CONFIG), {
            id: 13,
            content: '<p>New</p>',
        });
        expect(result.result).toContain('raw_html');
        expect(client.update).toHaveBeenCalledWith('page', 13, {
            html: '<h1>Visual</h1>\n\n<p>New</p>\n',
        });
    });

    it('rejects missing sections, bad positions and empty content', async () => {
        const tool = new BookstackPageAppendTool(editClient(), TOOL_CONFIG);
        expectError(await run(tool, { id: 12, content: 'x', section: 'Missing' }), 'not found');
        expectError(
            await run(tool, { id: 12, content: 'x', section: 'O', position: 'middle' }),
            'position',
        );
        expectError(await run(tool, { id: 12, content: ' ' }), 'content');
        expectError(await run(tool, { id: 0, content: 'x' }), 'id');
        expectError(
            await run(tool, { id: 12, content: 'x', changelog: 'y'.repeat(181) }),
            'changelog',
        );
    });

    it('omits the revision note when the response has none', async () => {
        const client = fakeClient({
            getPageDetail: vi.fn(async () => ({ ...PAGE, markdown: '# One\n\nA' })),
            update: vi.fn(async () => ({})),
        });
        const result = await run(new BookstackPageAppendTool(client, TOOL_CONFIG), {
            id: 12,
            content: 'New',
        });
        expect(result.result).not.toContain('revision');
    });

    it('rejects ambiguous sections', async () => {
        const tool = new BookstackPageAppendTool(
            editClient({ ...PAGE, markdown: '# A\n## B\n## A' }),
            TOOL_CONFIG,
        );
        expectError(await run(tool, { id: 12, content: 'x', section: 'A' }), 'ambiguous');
    });
});
