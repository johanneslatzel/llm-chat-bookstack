import { describe, it, expect, vi } from 'vitest';
import { ResultStatus } from '@johannes.latzel/llm-chat-tool';
import { BookstackExportTool } from '../../src/tools/export.js';
import { BookstackCreateTool } from '../../src/tools/create.js';
import { BookstackUpdateTool } from '../../src/tools/update.js';
import { BookstackDeleteTool } from '../../src/tools/delete.js';
import { buildTags } from '../../src/tools/params.js';
import { TOOL_CONFIG, expectError, fakeClient, run } from '../helper/tools.js';

describe('export tool', () => {
    it('returns text', async () => {
        const tool = new BookstackExportTool(fakeClient(), TOOL_CONFIG);
        const result = await run(tool, { entity: 'page', id: 1, format: 'markdown' });
        expect(result.status).toBe(ResultStatus.Success);
        expect(result.result).toBe('exported text');
        expect((await run(tool, { entity: 'page', id: 1, format: 'plaintext' })).status).toBe(
            ResultStatus.Success,
        );
        expect((await run(tool, { entity: 'page', id: 1, format: 'html' })).status).toBe(
            ResultStatus.Success,
        );
    });

    it('returns full text exports without applying the normal output cap', async () => {
        const html = '<html>' + 'x'.repeat(100) + '</html>';
        const tool = new BookstackExportTool(fakeClient({ export: vi.fn(async () => html) }), {
            maxChars: 5,
            maxExportChars: 1000,
        });
        const result = await run(tool, { entity: 'page', id: 1, format: 'html' });
        expect(result.status).toBe(ResultStatus.Success);
        expect(result.result).toBe(html);
        expect(result.result).not.toContain('[truncated]');
        expect(result.result).toContain('</html>');
    });

    it('rejects text exports above the export limit', async () => {
        const tool = new BookstackExportTool(
            fakeClient({ export: vi.fn(async () => 'x'.repeat(11)) }),
            { maxChars: 1000, maxExportChars: 10 },
        );
        expectError(await run(tool, { entity: 'page', id: 1, format: 'markdown' }), 'too large');
    });

    it('uses the export limit for binary formats', async () => {
        const tool = new BookstackExportTool(
            fakeClient({
                export: vi.fn(async () => ({
                    data: Buffer.from([1, 2, 3]),
                    contentType: 'application/pdf',
                })),
            }),
            { maxChars: 2, maxExportChars: 1000 },
        );
        const result = await run(tool, { entity: 'page', id: 1, format: 'pdf' });
        expect(result.status).toBe(ResultStatus.Success);
    });

    it('returns bounded base64 for binary formats', async () => {
        const tool = new BookstackExportTool(
            fakeClient({
                export: vi.fn(async () => ({
                    data: Buffer.from([1, 2, 3]),
                    contentType: 'application/pdf',
                })),
            }),
            TOOL_CONFIG,
        );
        const result = await run(tool, { entity: 'page', id: 1, format: 'pdf' });
        expect(result.status).toBe(ResultStatus.Success);
        expect(result.result).toContain('content-type: application/pdf');
        expect(result.result).toContain(Buffer.from([1, 2, 3]).toString('base64'));
    });

    it('falls back to application/octet-stream', async () => {
        const tool = new BookstackExportTool(
            fakeClient({
                export: vi.fn(async () => ({ data: Buffer.from([1]), contentType: '' })),
            }),
            TOOL_CONFIG,
        );
        const result = await run(tool, { entity: 'page', id: 1, format: 'zip' });
        expect(result.result).toContain('content-type: application/octet-stream');
    });

    it('rejects shelves, bad formats and oversized binary output', async () => {
        expectError(
            await run(new BookstackExportTool(fakeClient(), TOOL_CONFIG), {
                entity: 'shelf',
                id: 1,
                format: 'html',
            }),
            'shelves',
        );
        expectError(
            await run(new BookstackExportTool(fakeClient(), TOOL_CONFIG), {
                entity: 'page',
                id: 1,
                format: 'nope',
            }),
            'format',
        );
        const tiny = fakeClient({
            export: vi.fn(async () => ({
                data: Buffer.from('hello'),
                contentType: 'application/zip',
            })),
        });
        expectError(
            await run(new BookstackExportTool(tiny, { maxChars: 2, maxExportChars: 2 }), {
                entity: 'page',
                id: 1,
                format: 'zip',
            }),
            'too large',
        );
    });
});

describe('write tools', () => {
    it('creates a book with tags and default template', async () => {
        const client = fakeClient();
        const tool = new BookstackCreateTool(client, TOOL_CONFIG);
        const result = await run(tool, {
            entity: 'book',
            name: 'Book',
            description: 'd',
            description_html: '<p>d</p>',
            default_template_id: 3,
            tags: [
                { name: 'A', value: 'B' },
                { name: 'C', value: 'D', order: 1 },
            ],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.create).toHaveBeenCalledWith('book', {
            name: 'Book',
            description: 'd',
            description_html: '<p>d</p>',
            default_template_id: 3,
            tags: [
                { name: 'A', value: 'B' },
                { name: 'C', value: 'D', order: 1 },
            ],
        });
    });

    it('formats string success output', async () => {
        const tool = new BookstackCreateTool(
            fakeClient({ create: vi.fn(async () => 'created') }),
            TOOL_CONFIG,
        );
        const result = await run(tool, { entity: 'book', name: 'B' });
        expect(result.result).toBe('created');
    });

    it('creates a chapter and requires book_id/name', async () => {
        const tool = new BookstackCreateTool(fakeClient(), TOOL_CONFIG);
        expect(
            (await run(tool, { entity: 'chapter', book_id: 1, name: 'C', priority: 2 })).status,
        ).toBe(ResultStatus.Success);
        expectError(await run(tool, { entity: 'chapter', name: 'C' }), 'book_id');
        expectError(await run(tool, { entity: 'chapter', book_id: 1 }), 'name');
    });

    it('creates a page with html or markdown and validates parents/content', async () => {
        const tool = new BookstackCreateTool(fakeClient(), TOOL_CONFIG);
        expect(
            (await run(tool, { entity: 'page', book_id: 1, name: 'P', html: '<p>x</p>' })).status,
        ).toBe(ResultStatus.Success);
        expect(
            (
                await run(tool, {
                    entity: 'page',
                    chapter_id: 2,
                    name: 'P',
                    markdown: '# x',
                    changelog: 'new',
                })
            ).status,
        ).toBe(ResultStatus.Success);
        expectError(
            await run(tool, { entity: 'page', name: 'P', html: 'x' }),
            'book_id or chapter_id',
        );
        expectError(await run(tool, { entity: 'page', book_id: 1, name: 'P' }), 'html or markdown');
        expectError(await run(tool, { entity: 'page', book_id: 1, html: 'x' }), 'name');
    });

    it('creates a shelf with ordered books and validates ids', async () => {
        const client = fakeClient();
        const tool = new BookstackCreateTool(client, TOOL_CONFIG);
        expect((await run(tool, { entity: 'shelf', name: 'S', books: [3, 1] })).status).toBe(
            ResultStatus.Success,
        );
        expect(client.create).toHaveBeenCalledWith('shelf', { name: 'S', books: [3, 1] });
        expect((await run(tool, { entity: 'shelf', name: 'S' })).status).toBe(ResultStatus.Success);
        expectError(await run(tool, { entity: 'shelf' }), 'name');
        expectError(await run(tool, { entity: 'shelf', name: 'S', books: [0] }), 'books');
        expectError(await run(tool, { entity: 'shelf', name: 'S', books: 'x' }), 'books');
    });

    it('buildTags returns undefined for missing tags', () => {
        expect(buildTags(undefined)).toBeUndefined();
    });

    it('rejects invalid tags and entities', async () => {
        const tool = new BookstackCreateTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { entity: 'nope', name: 'x' }), 'entity');
        expectError(await run(tool, { entity: 'book', name: 'x', tags: 'nope' }), 'tags');
        expectError(await run(tool, { entity: 'book', name: 'x', tags: [1] }), 'tags[0]');
        expectError(await run(tool, { entity: 'book', name: 'x', tags: [null] }), 'tags[0]');
        expectError(await run(tool, { entity: 'book', name: 'x', tags: [[]] }), 'tags[0]');
        expectError(await run(tool, { entity: 'book', name: 'x', tags: [{ value: 'v' }] }), 'name');
        expectError(await run(tool, { entity: 'book', name: 'x', tags: [{ name: 'n' }] }), 'value');
        expectError(
            await run(tool, {
                entity: 'book',
                name: 'x',
                tags: [{ name: 'n', value: 'v', order: 1.5 }],
            }),
            'order',
        );
    });

    it('updates books, chapters, pages and shelves', async () => {
        const client = fakeClient();
        const tool = new BookstackUpdateTool(client, TOOL_CONFIG);
        expect((await run(tool, { entity: 'book', id: 1, name: 'B' })).status).toBe(
            ResultStatus.Success,
        );
        expect((await run(tool, { entity: 'chapter', id: 2, book_id: 3 })).status).toBe(
            ResultStatus.Success,
        );
        expect((await run(tool, { entity: 'chapter', id: 2, name: 'C' })).status).toBe(
            ResultStatus.Success,
        );
        expect((await run(tool, { entity: 'page', id: 4, chapter_id: 5, html: 'x' })).status).toBe(
            ResultStatus.Success,
        );
        expect((await run(tool, { entity: 'page', id: 4, book_id: 5, name: 'P' })).status).toBe(
            ResultStatus.Success,
        );
        expect((await run(tool, { entity: 'shelf', id: 6, books: [1, 2] })).status).toBe(
            ResultStatus.Success,
        );
        expect(client.update).toHaveBeenCalledWith('shelf', 6, { books: [1, 2] });
    });

    it('update rejects empty payloads, bad ids and bad names', async () => {
        const tool = new BookstackUpdateTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { entity: 'book', id: 1 }), 'at least one field');
        expectError(await run(tool, { entity: 'book', id: 0, name: 'x' }), 'id');
        expectError(await run(tool, { entity: 'book', id: 1, name: '' }), 'name');
        expectError(await run(tool, { entity: 'chapter', id: 1, book_id: 0 }), 'book_id');
        expectError(await run(tool, { entity: 'page', id: 1, book_id: 0 }), 'book_id');
        expectError(await run(tool, { entity: 'shelf', id: 1, name: '' }), 'name');
        expectError(await run(tool, { entity: 'nope', id: 1, name: 'x' }), 'entity');
    });

    it('deletes an entity', async () => {
        const client = fakeClient();
        const tool = new BookstackDeleteTool(client, TOOL_CONFIG);
        const result = await run(tool, { entity: 'page', id: 1 });
        expect(result.status).toBe(ResultStatus.Success);
        expect(result.result).toBe('deleted page 1');
        expect(client.remove).toHaveBeenCalledWith('page', 1);
    });

    it('delete rejects bad input', async () => {
        const tool = new BookstackDeleteTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { entity: 'nope', id: 1 }), 'entity');
        expectError(await run(tool, { entity: 'page', id: 1.5 }), 'id');
    });
});
