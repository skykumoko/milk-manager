import { validData } from './data.mjs';

const origin = 'https://skykumoko.github.io';
const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '600',
    'Cache-Control': 'no-store',
    'Vary': 'Origin'
};

async function authorized(request, secret) {
    if (typeof secret !== 'string' || secret.length < 32) return false;
    const digest = async value => new Uint8Array(await crypto.subtle.digest(
        'SHA-256', new TextEncoder().encode(value)
    ));
    const [actual, expected] = await Promise.all([
        digest(request.headers.get('Authorization') || ''), digest('Bearer ' + secret)
    ]);
    let diff = 0;
    for (let i = 0; i < expected.length; i++) diff |= actual[i] ^ expected[i];
    return diff === 0;
}

export default {
    async fetch(request, env) {
        const reply = (status, data = null) => Response.json(data, { status, headers });
        if (new URL(request.url).pathname !== '/api/milk') return reply(404);
        const caller = request.headers.get('Origin');
        if (caller && caller !== origin) return reply(403);
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
        if (!await authorized(request, env.MILK_SYNC_KEY)) return reply(401);
        try {
            if (request.method === 'GET') {
                const row = await env.DB.prepare('SELECT version, data FROM inventory WHERE id = 1').first();
                return reply(200, row ? { version: row.version, data: JSON.parse(row.data) }
                    : { version: 0, data: null });
            }
            if (request.method !== 'PUT') return reply(405);
            if (request.headers.get('Content-Type') !== 'application/json') return reply(415);
            if (Number(request.headers.get('Content-Length')) > 128000) return reply(413);

            const body = await request.text();
            if (new TextEncoder().encode(body).length > 128000) return reply(413);
            const { version, data } = JSON.parse(body) ?? {};
            if (!Number.isSafeInteger(version) || version < 0 || !validData(data)) return reply(400);

            // 首次迁移和后续修改都在单条 SQL 内校验版本，避免并发覆盖。
            const payload = JSON.stringify(data);
            const result = version === 0
                ? await env.DB.prepare('INSERT OR IGNORE INTO inventory (id, version, data) VALUES (1, 1, ?)').bind(payload).run()
                : await env.DB.prepare('UPDATE inventory SET version = version + 1, data = ? WHERE id = 1 AND version = ?').bind(payload, version).run();
            if (result.meta.changes !== 1) return reply(409);
            return reply(200, { version: version + 1, data });
        } catch (error) {
            return reply(error instanceof SyntaxError && request.method === 'PUT' ? 400 : 503);
        }
    }
};
