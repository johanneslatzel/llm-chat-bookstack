import { describe, expect, it, vi } from 'vitest';
import { ResultStatus } from '@johannes.latzel/llm-chat-tool';
import { BookstackSearchTool } from '../../src/tools/search.js';
import { TOOL_CONFIG, expectError, fakeClient, run } from '../helper/tools.js';

function searchClient(preview: unknown) {
    return fakeClient({
        search: vi.fn(async () => ({
            data: [{ id: 1, name: 'P', type: 'page', url: 'u', preview_html: preview }],
            total: 1,
        })),
    });
}

describe('bookstack_search previews', () => {
    it('uses the object content field from current BookStack versions', async () => {
        const result = await run(
            new BookstackSearchTool(
                searchClient({ name: 'P', content: '<em>Hello</em> world' }),
                TOOL_CONFIG,
            ),
            { query: 'x' },
        );
        expect(JSON.parse(result.result.split('\n')[1]!)).toMatchObject({
            id: 1,
            preview: 'Hello world',
        });
    });

    it('falls back to the object name field', async () => {
        const result = await run(
            new BookstackSearchTool(searchClient({ name: 'Name' }), TOOL_CONFIG),
            { query: 'x' },
        );
        expect(JSON.parse(result.result.split('\n')[1]!).preview).toBe('Name');
    });

    it('omits the preview when the field is unusable', async () => {
        const result = await run(new BookstackSearchTool(searchClient(undefined), TOOL_CONFIG), {
            query: 'x',
        });
        expect(JSON.parse(result.result.split('\n')[1]!)).toEqual({
            id: 1,
            name: 'P',
            type: 'page',
        });
    });

    it('bounds the preview with preview_chars', async () => {
        const result = await run(
            new BookstackSearchTool(searchClient('<p>Hello world</p>'), TOOL_CONFIG),
            { query: 'x', preview_chars: 5 },
        );
        expect(JSON.parse(result.result.split('\n')[0]!)._meta.preview_chars).toBe(5);
        expect(JSON.parse(result.result.split('\n')[1]!).preview).toBe('He...');
    });

    it('returns preview and preview_html in full view', async () => {
        const result = await run(new BookstackSearchTool(searchClient('<p>x</p>'), TOOL_CONFIG), {
            query: 'x',
            view: 'full',
        });
        const item = JSON.parse(result.result.split('\n')[1]!);
        expect(item.preview).toBe('x');
        expect(item.preview_html).toBe('<p>x</p>');
    });

    it('allows fields to select the preview only', async () => {
        const result = await run(new BookstackSearchTool(searchClient('<p>x</p>'), TOOL_CONFIG), {
            query: 'x',
            fields: ['id', 'preview'],
        });
        expect(JSON.parse(result.result.split('\n')[1]!)).toEqual({ id: 1, preview: 'x' });
    });

    it('rejects invalid preview lengths', async () => {
        const tool = new BookstackSearchTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { query: 'x', preview_chars: 0 }), 'preview_chars');
        expectError(await run(tool, { query: 'x', preview_chars: 2001 }), 'at most');
    });

    it('still succeeds with an empty result set', async () => {
        const client = fakeClient({ search: vi.fn(async () => ({ data: [], total: 0 })) });
        const result = await run(new BookstackSearchTool(client, TOOL_CONFIG), { query: 'x' });
        expect(result.status).toBe(ResultStatus.Success);
        expect(result.result.split('\n')).toHaveLength(1);
    });
});
