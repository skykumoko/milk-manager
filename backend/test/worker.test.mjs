import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker.mjs';

const key = crypto.randomUUID();
const origin = 'https://skykumoko.github.io';
const data = { stock: ['🥛'], history: [{ type: 'drink', amount: 2, time: '2026/12/01 10:00:00' }] };

function setup() {
    const db = new DatabaseSync(':memory:');
    db.exec(readFileSync(new URL('../migrations/0001_inventory.sql', import.meta.url), 'utf8'));
    const env = {
        MILK_SYNC_KEY: key,
        DB: {
            prepare(sql) {
                const statement = db.prepare(sql);
                return {
                    first: () => statement.get(),
                    bind: (...params) => ({ run: () => ({ meta: statement.run(...params) }) })
                };
            }
        }
    };
    return (method, body, headers) => worker.fetch(new Request('https://milk.example/api/milk', {
        method, body: JSON.stringify(body), headers: {
            Origin: origin, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', ...headers
        }
    }), env);
}

test('preflight, access control and cache policy', async () => {
    const call = setup();
    const response = await call('OPTIONS', undefined, { Authorization: '' });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    assert.equal((await call('GET')).headers.get('Cache-Control'), 'no-store');
    assert.equal((await call('GET', undefined, { Authorization: '' })).status, 401);
    assert.equal((await call('PUT', {}, { Authorization: 'Bearer incorrect' })).status, 401);
    assert.equal((await call('GET', undefined, { Origin: 'https://other.example' })).status, 403);
});

test('initial upload, stale device, restore and reset', async () => {
    const call = setup();
    assert.deepEqual(await (await call('GET')).json(), { version: 0, data: null });
    assert.equal((await call('PUT', { version: 0, data })).status, 200);
    assert.equal((await call('PUT', { version: 0, data })).status, 409);
    assert.deepEqual(await (await call('GET')).json(), { version: 1, data });
    const empty = { stock: [], history: [] };
    assert.equal((await call('PUT', { version: 1, data: empty })).status, 200);
    assert.equal((await call('PUT', { version: 1, data })).status, 409);
    assert.deepEqual(await (await call('GET')).json(), { version: 2, data: empty });
});

test('invalid payloads leave existing records untouched', async () => {
    const call = setup();
    await call('PUT', { version: 0, data });
    for (const invalid of [null, {}, { ...data, stock: [null] }, { ...data, history: Array(51).fill(data.history[0]) },
        { ...data, history: [{ ...data.history[0], amount: -1 }] }]) {
        assert.equal((await call('PUT', { version: 1, data: invalid })).status, 400);
    }
    assert.deepEqual(await (await call('GET')).json(), { version: 1, data });
});

test('upgrade stored milk to both foods, reject invalid writes and reset just one food', async () => {
    const call = setup();
    await call('PUT', { version: 0, data });
    const updated = { ...data, milkExpiry: '2028-02-29',
        cookie: { qty: 9, expiry: '2028-03-20', history: [{ type: 'add', amount: 9, time: '2026-12-16 09:00:00' }] } };
    assert.equal((await call('PUT', { version: 1, data: updated })).status, 200);
    assert.equal((await call('PUT', { version: 2, data: { ...updated, cookie: null } })).status, 400);
    assert.deepEqual((await (await call('GET')).json()).data, updated);
    const reset = { ...updated, stock: [], history: [], milkExpiry: '' };
    assert.equal((await call('PUT', { version: 2, data: reset })).status, 200);
    assert.deepEqual((await (await call('GET')).json()).data, reset);
});
