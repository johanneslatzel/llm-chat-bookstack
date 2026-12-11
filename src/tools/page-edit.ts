import { Entity, PageSourceFormat, PageSourceRequest } from '@johannes.latzel/bookstack-client';
import type { BookstackClient, JsonObject } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    PropertyType,
    ResultStatus,
    ToolParameterProperty,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackTool } from './tool.js';
import { parseBoolean } from '../lib/output.js';
import { pageSourceFromDetail, stringField } from '../lib/page-source.js';
import { requireExactString, requireId, requireString } from '../lib/params.js';

/** Maximum length of a BookStack page changelog. */
const CHANGELOG_MAX = 180;

function countOccurrences(haystack: string, needle: string): number {
    let count = 0;
    let index = 0;
    while ((index = haystack.indexOf(needle, index)) !== -1) {
        count += 1;
        index += needle.length;
    }
    return count;
}

function parseChangelog(raw: unknown): string | undefined {
    if (raw === undefined) return undefined;
    const changelog = requireString(raw, 'changelog');
    if (changelog.length > CHANGELOG_MAX) {
        throw new Error(`changelog must be at most ${CHANGELOG_MAX} characters`);
    }
    return changelog;
}

/** Edits page content by exact find-and-replace. */
export class BookstackPageEditTool extends BookstackTool {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super(
            'bookstack_page_edit',
            'Edit one BookStack page by replacing exact text in its stored source. Reads the page first and sends only the changed source plus changelog, so tags, name, and location stay untouched. Refuses missing or ambiguous matches unless replace_all is true. Use dry_run to preview and expected_updated_at to reject a stale page.',
            new ToolParameters(
                {
                    id: ToolParameterProperty.integer('Page id.'),
                    old_string: ToolParameterProperty.string(
                        'Exact literal text to find. Whitespace, line endings, and case must match.',
                    ),
                    new_string: ToolParameterProperty.string(
                        'Replacement text. An empty string deletes the match.',
                    ),
                    replace_all: new ToolParameterProperty(
                        'Replace every occurrence instead of requiring a unique match. Default false.',
                        PropertyType.Boolean,
                    ),
                    dry_run: new ToolParameterProperty(
                        'Report the change without writing it. Default false.',
                        PropertyType.Boolean,
                    ),
                    expected_updated_at: ToolParameterProperty.string(
                        'Reject the edit when the page updated_at differs from this value.',
                    ),
                    changelog: ToolParameterProperty.string(
                        `Optional revision summary, 1-${CHANGELOG_MAX} characters.`,
                    ),
                },
                ['id', 'old_string', 'new_string'],
            ),
            client,
            toolConfig,
        );
    }

    protected async onExecute(args: Record<string, unknown>): Promise<PartialToolResult> {
        return this.run(async () => {
            const id = requireId(args.id, 'id');
            const oldString = requireExactString(args.old_string, 'old_string');
            if (typeof args.new_string !== 'string') {
                throw new Error('new_string must be a string');
            }
            const newString = args.new_string;
            if (oldString === newString) {
                throw new Error('old_string and new_string are identical');
            }
            const replaceAll = parseBoolean(args.replace_all, 'replace_all', false);
            const dryRun = parseBoolean(args.dry_run, 'dry_run', false);
            const expected =
                args.expected_updated_at === undefined
                    ? undefined
                    : requireString(args.expected_updated_at, 'expected_updated_at');
            const changelog = parseChangelog(args.changelog);
            const detail = await this.client.getPageDetail(id);
            if (expected !== undefined && stringField(detail, 'updated_at') !== expected) {
                throw new Error(
                    `page was updated since it was read (expected updated_at ${expected}, current ${stringField(detail, 'updated_at') || 'missing'})`,
                );
            }
            const source = pageSourceFromDetail(detail, PageSourceRequest.Markdown);
            const occurrences = countOccurrences(source.content, oldString);
            if (occurrences === 0) {
                throw new Error(
                    'old_string not found in page source; read the page first and match its exact text',
                );
            }
            if (occurrences > 1 && !replaceAll) {
                throw new Error(
                    `old_string occurs ${occurrences} times; set replace_all or include surrounding text`,
                );
            }
            const firstMatch = source.content.indexOf(oldString);
            const replacement = replaceAll
                ? source.content.split(oldString).join(newString)
                : source.content.slice(0, firstMatch) +
                  newString +
                  source.content.slice(firstMatch + oldString.length);
            const name = stringField(detail, 'name');
            if (dryRun) {
                return {
                    result: `Dry run: would replace ${occurrences} occurrence${occurrences === 1 ? '' : 's'} in page ${id} "${name}" (${source.format}); nothing written`,
                    status: ResultStatus.Success,
                };
            }
            const field = source.format === PageSourceFormat.Markdown ? 'markdown' : 'html';
            const payload: JsonObject = { [field]: replacement };
            if (changelog !== undefined) payload['changelog'] = changelog;
            const updated = await this.client.update(Entity.Page, id, payload);
            const revision = updated['revision_count'];
            const revisionNote = typeof revision === 'number' ? `, revision ${revision}` : '';
            return {
                result: `Replaced ${occurrences} occurrence${occurrences === 1 ? '' : 's'} in page ${id} "${name}" (${source.format}${revisionNote})`,
                status: ResultStatus.Success,
            };
        });
    }
}
