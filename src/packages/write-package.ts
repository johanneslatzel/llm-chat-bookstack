import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import { ToolPackage } from '@johannes.latzel/llm-chat-tool';
import type { BookstackToolConfig } from '../lib/config.js';
import { BookstackCreateTool } from '../tools/create.js';
import { BookstackDeleteTool } from '../tools/delete.js';
import { BookstackMoveTool } from '../tools/move.js';
import { BookstackPageAppendTool } from '../tools/page-append.js';
import { BookstackPageEditTool } from '../tools/page-edit.js';
import { BookstackShelfAddBooksTool } from '../tools/shelf-add-books.js';
import { BookstackShelfOrderBooksTool } from '../tools/shelf-order-books.js';
import { BookstackShelfRemoveBooksTool } from '../tools/shelf-remove-books.js';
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
            new BookstackPageEditTool(client, toolConfig),
            new BookstackPageAppendTool(client, toolConfig),
            new BookstackMoveTool(client, toolConfig),
            new BookstackShelfAddBooksTool(client, toolConfig),
            new BookstackShelfRemoveBooksTool(client, toolConfig),
            new BookstackShelfOrderBooksTool(client, toolConfig),
        ]);
    }
}
