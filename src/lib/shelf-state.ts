import { Entity } from '@johannes.latzel/bookstack-client';
import type { BookstackClient, JsonObject } from '@johannes.latzel/bookstack-client';
import { requireId } from './params.js';
import { isRecord } from './response.js';

interface ShelfState {
    shelf: JsonObject;
    ids: number[];
}

/** Reads a shelf and extracts its current ordered book ids. */
export async function readShelf(client: BookstackClient, shelfId: number): Promise<ShelfState> {
    const shelf = await client.get(Entity.Shelf, shelfId);
    const books = shelf['books'];
    if (!Array.isArray(books)) {
        throw new Error(`shelf ${shelfId} response has no books array`);
    }
    const ids = books.map((entry, index) => {
        if (!isRecord(entry)) {
            throw new Error(`shelf ${shelfId} books[${index}] is malformed`);
        }
        return requireId(entry['id'], `shelf ${shelfId} books[${index}].id`);
    });
    return { shelf, ids };
}

/** Parses a tool argument into positive book ids. */
export function parseBookIds(raw: unknown): number[] {
    if (!Array.isArray(raw)) throw new Error('books must be an array of book ids');
    return raw.map((id, index) => requireId(id, `books[${index}]`));
}

/** Replaces the shelf's ordered book assignment. */
export async function updateBooks(
    client: BookstackClient,
    shelfId: number,
    ids: number[],
): Promise<JsonObject> {
    return client.update(Entity.Shelf, shelfId, { books: ids });
}
