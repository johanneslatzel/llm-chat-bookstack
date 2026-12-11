import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import { ToolPackage } from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackExportTool } from '../tools/export.js';
import { BookstackGetTool } from '../tools/get.js';
import { BookstackListTool } from '../tools/list.js';
import { BookstackPageOutlineTool } from '../tools/outline.js';
import { BookstackPageReadTool } from '../tools/page-read.js';
import { BookstackRecentChangesTool } from '../tools/recent-changes.js';
import { BookstackSearchTool } from '../tools/search.js';

/** Read-only BookStack tools. */
export class BookstackReadToolPackage extends ToolPackage {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super([
            new BookstackSearchTool(client, toolConfig),
            new BookstackListTool(client, toolConfig),
            new BookstackGetTool(client, toolConfig),
            new BookstackExportTool(client, toolConfig),
            new BookstackPageReadTool(client, toolConfig),
            new BookstackPageOutlineTool(client, toolConfig),
            new BookstackRecentChangesTool(client, toolConfig),
        ]);
    }
}
