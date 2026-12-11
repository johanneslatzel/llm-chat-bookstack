import { expect, vi } from 'vitest';
import type { ToolResult } from '@johannes.latzel/llm-chat-tool';
import { ResultStatus } from '@johannes.latzel/llm-chat-tool';
import type { BookstackClient } from '@johannes.latzel/bookstack-client';

export const TOOL_CONFIG = { maxChars: 10000, maxExportChars: 10000 };

/** Creates a fake BookStack client with per-method overrides. */
export function fakeClient(overrides: Record<string, unknown> = {}): BookstackClient {
    const client = {
        search: vi.fn(async () => ({
            data: [{ id: 1, name: 'P', type: 'page', url: 'u', preview_html: '<p>x</p>' }],
            total: 1,
        })),
        list: vi.fn(async () => ({
            data: [
                { id: 1, name: 'Alpha', slug: 'alpha', updated_at: 'u1', description_html: '<p>' },
            ],
            total: 1,
        })),
        get: vi.fn(async () => ({
            id: 1,
            name: 'page',
            html: '<p>x</p>',
            raw_html: '<p>x</p>',
            markdown: '# x',
        })),
        getPageDetail: vi.fn(async () => ({
            id: 1,
            name: 'page',
            html: '<p>x</p>',
            raw_html: '<p>x</p>',
            markdown: '# x',
        })),
        create: vi.fn(async () => ({ id: 2 })),
        update: vi.fn(async () => ({ id: 2 })),
        remove: vi.fn(async () => undefined),
        export: vi.fn(async () => 'exported text'),
        ...overrides,
    };
    return client as unknown as BookstackClient;
}

/** Executes one tool and returns its first result. */
export async function run(
    tool: { execute(args: Record<string, unknown>): Promise<ToolResult[]> },
    args: Record<string, unknown>,
): Promise<ToolResult> {
    const [result] = await tool.execute(args);
    return result!;
}

/** Asserts an error result containing the given text. */
export function expectError(result: ToolResult, text: string): void {
    expect(result.status).toBe(ResultStatus.Error);
    expect(result.result).toContain(text);
}
