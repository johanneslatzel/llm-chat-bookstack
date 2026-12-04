import { Entity } from '@johannes.latzel/bookstack-client';
import type { ToolParameterProperty } from '@johannes.latzel/llm-chat-tool';
import {
    booksProperty,
    optionalInteger,
    optionalString,
    pickFields,
    requireId,
    requireString,
    tagProperty,
} from './params.js';

function buildBooks(raw: unknown): number[] | undefined {
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw)) throw new Error('books must be an array of book ids');
    return raw.map((id, index) => requireId(id, `books[${index}]`));
}

function bookPayload(args: Record<string, unknown>, create: boolean): Record<string, unknown> {
    const payload = pickFields(args, [
        'name',
        'description',
        'description_html',
        'default_template_id',
    ]);
    if (create) payload.name = requireString(args.name, 'name');
    else if (args.name !== undefined) payload.name = requireString(args.name, 'name');
    return payload;
}

function chapterPayload(args: Record<string, unknown>, create: boolean): Record<string, unknown> {
    const payload = pickFields(args, [
        'book_id',
        'name',
        'description',
        'description_html',
        'priority',
        'default_template_id',
    ]);
    if (create) {
        payload.book_id = requireId(args.book_id, 'book_id');
        payload.name = requireString(args.name, 'name');
    } else {
        if (args.book_id !== undefined) payload.book_id = requireId(args.book_id, 'book_id');
        if (args.name !== undefined) payload.name = requireString(args.name, 'name');
    }
    return payload;
}

function pagePayload(args: Record<string, unknown>, create: boolean): Record<string, unknown> {
    const payload = pickFields(args, [
        'book_id',
        'chapter_id',
        'name',
        'html',
        'markdown',
        'priority',
        'changelog',
    ]);
    if (create) {
        if (args.book_id === undefined && args.chapter_id === undefined) {
            throw new Error('page create requires book_id or chapter_id');
        }
        if (args.book_id !== undefined) payload.book_id = requireId(args.book_id, 'book_id');
        if (args.chapter_id !== undefined)
            payload.chapter_id = requireId(args.chapter_id, 'chapter_id');
        payload.name = requireString(args.name, 'name');
        if (args.html === undefined && args.markdown === undefined) {
            throw new Error('page create requires html or markdown');
        }
    } else {
        if (args.book_id !== undefined) payload.book_id = requireId(args.book_id, 'book_id');
        if (args.chapter_id !== undefined)
            payload.chapter_id = requireId(args.chapter_id, 'chapter_id');
        if (args.name !== undefined) payload.name = requireString(args.name, 'name');
    }
    return payload;
}

function shelfPayload(args: Record<string, unknown>, create: boolean): Record<string, unknown> {
    const payload = pickFields(args, ['name', 'description', 'description_html']);
    if (create) payload.name = requireString(args.name, 'name');
    else if (args.name !== undefined) payload.name = requireString(args.name, 'name');
    const books = buildBooks(args.books);
    if (books !== undefined) payload.books = books;
    return payload;
}

/** Builds a create or update payload for one entity. */
export function buildPayload(
    entity: Entity,
    args: Record<string, unknown>,
    create: boolean,
): Record<string, unknown> {
    if (entity === Entity.Book) return bookPayload(args, create);
    if (entity === Entity.Chapter) return chapterPayload(args, create);
    if (entity === Entity.Page) return pagePayload(args, create);
    return shelfPayload(args, create);
}

/** Parameters accepted by create and update. */
export function writeProperties(): Record<string, ToolParameterProperty> {
    return {
        name: optionalString('Entity name. Required for create.'),
        description: optionalString('Plain-text description.'),
        description_html: optionalString('HTML description.'),
        tags: tagProperty('Tags for the entity.'),
        book_id: optionalInteger('Parent book id.'),
        chapter_id: optionalInteger('Parent chapter id.'),
        html: optionalString('Page HTML content.'),
        markdown: optionalString('Page markdown content.'),
        priority: optionalInteger('Display priority.'),
        changelog: optionalString('Page changelog, 1-180 characters.'),
        books: booksProperty(),
        default_template_id: optionalInteger('Default template page id for books/chapters.'),
    };
}
