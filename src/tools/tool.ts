import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import {
    PartialToolResult,
    ResultStatus,
    Tool,
    ToolParameters,
} from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import {
    JSON_INDENT,
    TRUNCATION_MARKER,
    TRUNCATION_RESERVE_CHARS,
    serializeResponse,
} from '../lib/output.js';
import type { SerializeRequest } from '../lib/output.js';

/** Shared base for BookStack tools. */
export abstract class BookstackTool extends Tool {
    protected readonly client: BookstackClient;
    protected readonly toolConfig: BookstackToolConfig;

    /**
     * @param name - Tool name.
     * @param description - Tool description.
     * @param parameters - Tool parameter schema.
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(
        name: string,
        description: string,
        parameters: ToolParameters,
        client: BookstackClient,
        toolConfig: BookstackToolConfig,
    ) {
        super(name, description, parameters);
        this.client = client;
        this.toolConfig = toolConfig;
    }

    /** Runs a tool body and converts thrown errors into tool errors. */
    protected async run(body: () => Promise<PartialToolResult>): Promise<PartialToolResult> {
        try {
            return await body();
        } catch (error) {
            // Tool bodies throw Error instances; surface their message.
            return {
                result: `BookStack error: ${(error as Error).message}`,
                status: ResultStatus.Error,
            };
        }
    }

    /** Serializes a value and caps it at the configured character limit. */
    protected format(value: unknown): string {
        const text = typeof value === 'string' ? value : JSON.stringify(value, null, JSON_INDENT);
        const max = this.toolConfig.maxChars;
        if (text.length <= max) return text;
        return `${text.slice(0, Math.max(0, max - TRUNCATION_RESERVE_CHARS))}${TRUNCATION_MARKER}`;
    }

    /** Builds a success result. */
    protected success(value: unknown): PartialToolResult {
        return { result: this.format(value), status: ResultStatus.Success };
    }

    /** Serializes a structured response with item-boundary truncation. */
    protected structured(request: Omit<SerializeRequest, 'maxChars'>): PartialToolResult {
        return {
            result: serializeResponse({ ...request, maxChars: this.toolConfig.maxChars }),
            status: ResultStatus.Success,
        };
    }
}
