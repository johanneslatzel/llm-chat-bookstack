import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { BookstackClient, BookstackClientConfiguration } from '@johannes.latzel/bookstack-client';
import { ResultStatus } from '@johannes.latzel/llm-chat-tool';
import { BookstackMoveTool } from '../../src/tools/move.js';
import { BookstackShelfAddBooksTool } from '../../src/tools/shelf-add-books.js';
import { BookstackShelfOrderBooksTool } from '../../src/tools/shelf-order-books.js';
import { BookstackShelfRemoveBooksTool } from '../../src/tools/shelf-remove-books.js';
import { TOOL_CONFIG, run } from '../helper/tools.js';
import { startMockBookstack } from '../helper/mock-bookstack.js';

let mock: Awaited<ReturnType<typeof startMockBookstack>>;

function client(): BookstackClient {
    return new BookstackClient(
        new BookstackClientConfiguration({
            baseUrl: mock.baseUrl,
            tokenId: 'id',
            tokenSecret: 'secret',
            timeoutMs: 1000,
            maxRetries: 1,
            retryBaseDelayMs: 1,
            retryMaxDelayMs: 10,
            concurrency: 1,
            cacheTtlMs: 0,
            cacheMaxPageDetails: 0,
        }),
    );
}

function shelfResponse(id: number, books: number[]): Record<string, unknown> {
    return { id, name: 'Shelf', books: books.map((bookId) => ({ id: bookId })) };
}

beforeEach(async () => {
    mock = await startMockBookstack({
        'GET /api/shelves/1': () => shelfResponse(1, [1, 2]),
        'PUT /api/shelves/1': (body) => {
            const ids = (body as { books: number[] }).books;
            return shelfResponse(1, ids);
        },
        'PUT /api/pages/4': (body) => ({ id: 4, name: 'Page', ...(body as object) }),
        'PUT /api/chapters/2': (body) => ({ id: 2, name: 'Chapter', ...(body as object) }),
    });
});

afterEach(async () => {
    await mock.close();
});

describe('move and shelf tools against a mock BookStack API', () => {
    it('moves a page to a book', async () => {
        const result = await run(new BookstackMoveTool(client(), TOOL_CONFIG), {
            entity: 'page',
            id: 4,
            book_id: 3,
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(mock.requests).toEqual([
            {
                method: 'PUT',
                path: '/api/pages/4',
                body: { book_id: 3 },
                authorization: 'Token id:secret',
                contentType: 'application/json',
            },
        ]);
    });

    it('moves a page to a chapter', async () => {
        const result = await run(new BookstackMoveTool(client(), TOOL_CONFIG), {
            entity: 'page',
            id: 4,
            chapter_id: 5,
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(mock.requests[0]?.body).toEqual({ chapter_id: 5 });
    });

    it('moves a chapter to a book', async () => {
        const result = await run(new BookstackMoveTool(client(), TOOL_CONFIG), {
            entity: 'chapter',
            id: 2,
            book_id: 3,
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(mock.requests).toEqual([
            {
                method: 'PUT',
                path: '/api/chapters/2',
                body: { book_id: 3 },
                authorization: 'Token id:secret',
                contentType: 'application/json',
            },
        ]);
    });

    it('adds books after reading the shelf', async () => {
        const result = await run(new BookstackShelfAddBooksTool(client(), TOOL_CONFIG), {
            shelf_id: 1,
            books: [2, 3],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(mock.requests.map((request) => `${request.method} ${request.path}`)).toEqual([
            'GET /api/shelves/1',
            'PUT /api/shelves/1',
        ]);
        expect(mock.requests[1]?.body).toEqual({ books: [1, 2, 3] });
    });

    it('removes books after reading the shelf', async () => {
        const result = await run(new BookstackShelfRemoveBooksTool(client(), TOOL_CONFIG), {
            shelf_id: 1,
            books: [2],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(mock.requests[1]?.body).toEqual({ books: [1] });
    });

    it('orders books after reading the shelf', async () => {
        const result = await run(new BookstackShelfOrderBooksTool(client(), TOOL_CONFIG), {
            shelf_id: 1,
            books: [2, 1],
        });
        expect(result.status).toBe(ResultStatus.Success);
        expect(mock.requests[1]?.body).toEqual({ books: [2, 1] });
    });

    it('surfaces BookStack API errors', async () => {
        const result = await run(new BookstackMoveTool(client(), TOOL_CONFIG), {
            entity: 'page',
            id: 99,
            book_id: 3,
        });
        expect(result.status).toBe(ResultStatus.Error);
        expect(result.result).toContain('Not Found');
    });
});
