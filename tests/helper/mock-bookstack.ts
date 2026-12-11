import * as http from 'node:http';
import type { AddressInfo } from 'node:net';

export interface RecordedRequest {
    method: string;
    path: string;
    body: unknown;
    authorization: string | undefined;
    contentType: string | undefined;
}

type Route = (body: unknown) => unknown;

/** Starts a local BookStack HTTP mock and records every request. */
export async function startMockBookstack(routes: Record<string, Route>): Promise<{
    baseUrl: string;
    requests: RecordedRequest[];
    close: () => Promise<void>;
}> {
    const requests: RecordedRequest[] = [];
    const server = http.createServer((request, response) => {
        let raw = '';
        request.on('data', (chunk: Buffer) => {
            raw += chunk.toString();
        });
        request.on('end', () => {
            const key = `${request.method ?? 'GET'} ${request.url ?? '/'}`;
            const body = raw.length > 0 ? (JSON.parse(raw) as unknown) : undefined;
            requests.push({
                method: request.method ?? 'GET',
                path: request.url ?? '/',
                body,
                authorization: request.headers.authorization,
                contentType: request.headers['content-type'],
            });
            const route = routes[key];
            if (route === undefined) {
                response.writeHead(404, { 'content-type': 'application/json' });
                response.end(JSON.stringify({ error: { message: 'Not Found' } }));
                return;
            }
            response.writeHead(200, { 'content-type': 'application/json' });
            response.end(JSON.stringify(route(body)));
        });
    });
    await new Promise<void>((resolve) => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address() as AddressInfo;
    return {
        baseUrl: `http://127.0.0.1:${address.port}`,
        requests,
        close: () =>
            new Promise<void>((resolve, reject) => {
                server.close((error) => {
                    if (error) reject(error);
                    else resolve();
                });
            }),
    };
}
