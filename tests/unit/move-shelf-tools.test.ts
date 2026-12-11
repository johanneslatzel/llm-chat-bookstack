import { describe, it, expect, vi } from 'vitest';
import { ResultStatus } from '@johannes.latzel/llm-chat-tool';
import { BookstackMoveTool } from '../../src/tools/move.js';
import { BookstackShelfAddBooksTool } from '../../src/tools/shelf-add-books.js';
import { BookstackShelfOrderBooksTool } from '../../src/tools/shelf-order-books.js';
import { BookstackShelfRemoveBooksTool } from '../../src/tools/shelf-remove-books.js';
import { TOOL_CONFIG, expectError, fakeClient, run } from '../helper/tools.js';

function shelfClient(books: unknown, updated: unknown = { id: 1, name: 'S', books: [] }) {
    const get = vi.fn(async () => ({ id: 1, name: 'S', books }));
    const update = vi.fn(async () => updated);
    return fakeClient({ get, update });
}

describe('bookstack_move', () => {
    it('moves a page to a book', async () => {
        const client = fakeClient();
        const result = await run(new BookstackMoveTool(client, TOOL_CONFIG), {
            entity: 'page',
            id: 4,
            book_id: 3,
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.update).toHaveBeenCalledWith('page', 4, { book_id: 3 });
    });

    it('moves a page to a chapter', async () => {
        const client = fakeClient();
        const result = await run(new BookstackMoveTool(client, TOOL_CONFIG), {
            entity: 'page',
            id: 4,
            chapter_id: 5,
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.update).toHaveBeenCalledWith('page', 4, { chapter_id: 5 });
    });

    it('moves a chapter to a book', async () => {
        const client = fakeClient();
        const result = await run(new BookstackMoveTool(client, TOOL_CONFIG), {
            entity: 'chapter',
            id: 2,
            book_id: 3,
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.update).toHaveBeenCalledWith('chapter', 2, { book_id: 3 });
    });

    it('rejects invalid entities and ids', async () => {
        const tool = new BookstackMoveTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { entity: 'book', id: 1, book_id: 2 }), 'entity');
        expectError(await run(tool, { entity: 'page', id: 0, book_id: 2 }), 'id');
        expectError(await run(tool, { entity: 'page', id: 1 }), 'exactly one');
        expectError(
            await run(tool, { entity: 'page', id: 1, book_id: 2, chapter_id: 3 }),
            'exactly one',
        );
        expectError(await run(tool, { entity: 'page', id: 1, book_id: 0 }), 'book_id');
        expectError(await run(tool, { entity: 'page', id: 1, chapter_id: 0 }), 'chapter_id');
        expectError(await run(tool, { entity: 'chapter', id: 1 }), 'book_id');
        expectError(
            await run(tool, { entity: 'chapter', id: 1, book_id: 2, chapter_id: 3 }),
            'chapter_id',
        );
    });
});

describe('bookstack_shelf_add_books', () => {
    it('appends books, ignores existing ids and preserves order', async () => {
        const client = shelfClient([{ id: 1 }, { id: 2 }], {
            id: 1,
            books: [{ id: 1 }, { id: 2 }, { id: 3 }],
        });
        const result = await run(new BookstackShelfAddBooksTool(client, TOOL_CONFIG), {
            shelf_id: 1,
            books: [2, 3],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.get).toHaveBeenCalledWith('shelf', 1);
        expect(client.update).toHaveBeenCalledWith('shelf', 1, { books: [1, 2, 3] });
    });

    it('is a no-op when every id is already present or the list is empty', async () => {
        const client = shelfClient([{ id: 1 }, { id: 2 }]);
        const tool = new BookstackShelfAddBooksTool(client, TOOL_CONFIG);
        expect((await run(tool, { shelf_id: 1, books: [1, 2] })).status).toBe(ResultStatus.Success);
        expect((await run(tool, { shelf_id: 1, books: [] })).status).toBe(ResultStatus.Success);
        expect(client.update).not.toHaveBeenCalled();
    });

    it('rejects non-array and invalid book ids', async () => {
        const tool = new BookstackShelfAddBooksTool(fakeClient(), TOOL_CONFIG);
        expectError(await run(tool, { shelf_id: 1, books: 'x' }), 'books must be an array');
        expectError(await run(tool, { shelf_id: 1, books: [0] }), 'books[0]');
    });

    it('rejects malformed shelf responses', async () => {
        expectError(
            await run(new BookstackShelfAddBooksTool(shelfClient(undefined), TOOL_CONFIG), {
                shelf_id: 1,
                books: [2],
            }),
            'no books array',
        );
        expectError(
            await run(new BookstackShelfAddBooksTool(shelfClient([null]), TOOL_CONFIG), {
                shelf_id: 1,
                books: [2],
            }),
            'malformed',
        );
        expectError(
            await run(new BookstackShelfAddBooksTool(shelfClient([{ id: 0 }]), TOOL_CONFIG), {
                shelf_id: 1,
                books: [2],
            }),
            'books[0].id',
        );
    });
});

describe('bookstack_shelf_remove_books', () => {
    it('removes books and preserves the remaining order', async () => {
        const client = shelfClient([{ id: 1 }, { id: 2 }, { id: 3 }], {
            id: 1,
            books: [{ id: 1 }, { id: 3 }],
        });
        const result = await run(new BookstackShelfRemoveBooksTool(client, TOOL_CONFIG), {
            shelf_id: 1,
            books: [2],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.update).toHaveBeenCalledWith('shelf', 1, { books: [1, 3] });
    });

    it('is a no-op when no requested book is present', async () => {
        const client = shelfClient([{ id: 1 }, { id: 2 }]);
        const result = await run(new BookstackShelfRemoveBooksTool(client, TOOL_CONFIG), {
            shelf_id: 1,
            books: [9],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.update).not.toHaveBeenCalled();
    });
});

describe('bookstack_shelf_order_books', () => {
    it('sets a new order', async () => {
        const client = shelfClient([{ id: 1 }, { id: 2 }, { id: 3 }], {
            id: 1,
            books: [{ id: 3 }, { id: 1 }, { id: 2 }],
        });
        const result = await run(new BookstackShelfOrderBooksTool(client, TOOL_CONFIG), {
            shelf_id: 1,
            books: [3, 1, 2],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(client.update).toHaveBeenCalledWith('shelf', 1, { books: [3, 1, 2] });
    });

    it('is a no-op when the order is unchanged and handles an empty shelf', async () => {
        const client = shelfClient([{ id: 1 }, { id: 2 }]);
        const tool = new BookstackShelfOrderBooksTool(client, TOOL_CONFIG);
        expect((await run(tool, { shelf_id: 1, books: [1, 2] })).status).toBe(ResultStatus.Success);
        expect(client.update).not.toHaveBeenCalled();

        const empty = shelfClient([]);
        expect(
            (
                await run(new BookstackShelfOrderBooksTool(empty, TOOL_CONFIG), {
                    shelf_id: 1,
                    books: [],
                })
            ).status,
        ).toBe(ResultStatus.Success);
        expect(empty.update).not.toHaveBeenCalled();
    });

    it('rejects length mismatches, unknown ids and duplicates', async () => {
        const tool = new BookstackShelfOrderBooksTool(
            shelfClient([{ id: 1 }, { id: 2 }, { id: 3 }]),
            TOOL_CONFIG,
        );
        expectError(await run(tool, { shelf_id: 1, books: [1, 2] }), 'exactly');
        expectError(await run(tool, { shelf_id: 1, books: [1, 2, 9] }), 'not on shelf');
        expectError(await run(tool, { shelf_id: 1, books: [1, 1, 2] }), 'more than once');
    });
});
