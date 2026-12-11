import { Entity } from '@johannes.latzel/bookstack-client';
import type { BookstackClient, JsonObject } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { requireId } from '../lib/params.js';

type MovableEntity = Entity.Page | Entity.Chapter;

function parseMovableEntity(raw: unknown): MovableEntity {
    if (raw === Entity.Page || raw === Entity.Chapter) return raw;
    throw new Error('entity must be one of: page, chapter');
}

function movePayload(entity: MovableEntity, args: Record<string, unknown>): JsonObject {
    if (entity === Entity.Chapter) {
        if (args.chapter_id !== undefined) {
            throw new Error('chapter_id is not valid for a chapter move');
        }
        return { book_id: requireId(args.book_id, 'book_id') };
    }
    const hasBook = args.book_id !== undefined;
    const hasChapter = args.chapter_id !== undefined;
    if (hasBook === hasChapter) {
        throw new Error('page move requires exactly one of book_id or chapter_id');
    }
    return hasBook
        ? { book_id: requireId(args.book_id, 'book_id') }
        : { chapter_id: requireId(args.chapter_id, 'chapter_id') };
}

/** Moves one BookStack page or chapter to a new parent. */
export class BookstackMoveTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_move',
            'Move one BookStack page or chapter to a new parent. A chapter requires book_id. A page requires exactly one of book_id or chapter_id; providing chapter_id moves the page into that chapter and infers its book.',
            new ToolParameters(
                {
                    entity: ToolParameterProperty.string('Entity: page or chapter.'),
                    id: ToolParameterProperty.integer('Entity id.'),
                    book_id: ToolParameterProperty.integer('Target book id.'),
                    chapter_id: ToolParameterProperty.integer('Target chapter id for a page.'),
                },
                ['entity', 'id'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const entity = parseMovableEntity(args.entity);
            const id = requireId(args.id, 'id');
            const payload = movePayload(entity, args);
            return this.success(await this.client.update(entity, id, payload));
        });
    }
}
