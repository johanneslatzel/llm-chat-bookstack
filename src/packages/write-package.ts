import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import { ToolPackage } from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackCreateTool } from '../tools/create.js';
import { BookstackDeleteTool } from '../tools/delete.js';
import { BookstackUpdateTool } from '../tools/update.js';

/** Write BookStack tools. */
export class BookstackWriteToolPackage extends ToolPackage {
    /**
     * @param client - BookStack client.
     * @param toolConfig - Tool-level settings.
     */
    constructor(client: BookstackClient, toolConfig: BookstackToolConfig) {
        super([
            new BookstackCreateTool(client, toolConfig),
            new BookstackUpdateTool(client, toolConfig),
            new BookstackDeleteTool(client, toolConfig),
        ]);
    }
}
