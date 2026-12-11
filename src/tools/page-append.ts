import { Entity, PageSourceFormat, PageSourceRequest } from '@johannes.latzel/bookstack-client';
import type { BookstackClient, JsonObject } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ResultStatus,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import {
    afterHeadingOffset,
    findHeading,
    insertBlock,
    pageSourceFromDetail,
    parseHeadings,
    stringField,
} from '../lib/page-source.js';
import { requireId, requireString } from '../lib/params.js';

/** Maximum length of a BookStack page changelog. */
const CHANGELOG_MAX = 180;

/** Where to insert content. */
enum InsertPosition {
    Start = 'start',
    End = 'end',
}

function parsePosition(raw: unknown): InsertPosition {
    if (raw === undefined) return InsertPosition.End;
    if (raw === InsertPosition.Start || raw === InsertPosition.End) return raw;
    throw new Error('position must be one of: start, end');
}

function requireText(raw: unknown, name: string): string {
    if (typeof raw !== 'string' || raw.trim().length === 0) {
        throw new Error(`${name} must be a non-empty string`);
    }
    return raw;
}

function parseChangelog(raw: unknown): string | undefined {
    if (raw === undefined) return undefined;
    const changelog = requireString(raw, 'changelog');
    if (changelog.length > CHANGELOG_MAX) {
        throw new Error(`changelog must be at most ${CHANGELOG_MAX} characters`);
    }
    return changelog;
}

/** Appends or prepends content to a page or one of its sections. */
export class BookstackPageAppendTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_page_append',
            'Insert content at the start or end of one BookStack page, or of a named heading section. Reads the page first and sends only the changed source plus changelog, so tags, name, and location stay untouched. Content must match the page editor: markdown for markdown pages, HTML for WYSIWYG pages.',
            new ToolParameters(
                {
                    id: ToolParameterProperty.integer('Page id.'),
                    content: ToolParameterProperty.string('Content to insert.'),
                    section: ToolParameterProperty.string(
                        'Optional heading text; inserts inside that section instead of the whole page.',
                    ),
                    position: ToolParameterProperty.string(
                        'Insert at the start or end of the page/section. Default end.',
                    ),
                    changelog: ToolParameterProperty.string(
                        `Optional revision summary, 1-${CHANGELOG_MAX} characters.`,
                    ),
                },
                ['id', 'content'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const id = requireId(args.id, 'id');
            const content = requireText(args.content, 'content');
            const section =
                args.section === undefined ? undefined : requireString(args.section, 'section');
            const position = parsePosition(args.position);
            const changelog = parseChangelog(args.changelog);
            const detail = await this.client.getPageDetail(id);
            const source = pageSourceFromDetail(detail, PageSourceRequest.Markdown);
            let index = position === InsertPosition.Start ? 0 : source.content.length;
            let where =
                position === InsertPosition.Start ? 'the start of the page' : 'the end of the page';
            if (section !== undefined) {
                const heading = findHeading(parseHeadings(source.content, source.format), section);
                index =
                    position === InsertPosition.Start
                        ? afterHeadingOffset(source.content, heading)
                        : heading.end_offset;
                where = `the ${position} of section "${heading.text}"`;
            }
            const replacement = insertBlock(source.content, index, content);
            const field = source.format === PageSourceFormat.Markdown ? 'markdown' : 'html';
            const payload: JsonObject = { [field]: replacement };
            if (changelog !== undefined) payload['changelog'] = changelog;
            const updated = await this.client.update(Entity.Page, id, payload);
            const revision = updated['revision_count'];
            const revisionNote = typeof revision === 'number' ? `, revision ${revision}` : '';
            const name = stringField(detail, 'name');
            return {
                result: `Inserted content at ${where} of page ${id} "${name}" (${source.format}, ${content.length} chars${revisionNote})`,
                status: ResultStatus.Success,
            };
        });
    }
}
