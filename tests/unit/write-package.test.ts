import { describe, it, expect } from 'vitest';
import type { BookstackClient } from '@johannes.latzel/bookstack-client';
import { BookstackWriteToolPackage } from '../../src/packages/write-package.js';

const client = {} as unknown as BookstackClient;
const toolConfig = { maxChars: 1000, maxExportChars: 1000 };

describe('BookstackWriteToolPackage', () => {
    it('groups write tools', () => {
        const pkg = new BookstackWriteToolPackage(client, toolConfig);
        expect(pkg.tools().map((tool) => tool.name)).toEqual([
            'bookstack_create',
            'bookstack_update',
            'bookstack_delete',
            'bookstack_page_edit',
            'bookstack_page_append',
            'bookstack_move',
            'bookstack_shelf_add_books',
            'bookstack_shelf_remove_books',
            'bookstack_shelf_order_books',
        ]);
    });
});
