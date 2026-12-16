import test from 'node:test';
import assert from 'node:assert/strict';
import { validData, snapshot } from '../data.mjs';
import { decode, encode, displayTime, record, undo, timestamp, daysLeft, today } from '../../inventory.mjs';

const legacy = {
    stock: ['🥛', '🥛'],
    history: [{ type: 'drink', amount: 1, time: '2026/12/16 09:42:36' }]
};

test('old local storage and backups keep milk and start with empty cookie inventory', () => {
    assert.ok(validData(legacy));
    const items = decode(snapshot({ ...legacy, sync: { version: 1 } }));
    assert.deepEqual(items[1], { qty: 0, expiry: '', history: [] });
    assert.deepEqual(encode(items), { ...legacy, cookie: items[1], milkExpiry: '' });
    assert.equal(displayTime(items[0].history[0].time), '2026-12-16 09:42:36');
    assert.equal(displayTime('2026-12-16T09:42'), '2026-12-16 09:42:00');
    assert.equal(timestamp(new Date(2026, 0, 5, 8, 1, 2)), '2026-01-05 08:01:02');
});

test('separate histories, date edits and undo survive a backup round trip', () => {
    const items = decode(snapshot(legacy));
    items[0].expiry = '2099-11-05';
    items[1].expiry = '2099-12-03';
    assert.equal(record(items[1], 16, '2026-12-16 12:01:00'), undefined);
    assert.equal(record(items[0], -2), undefined);
    const copy = decode(snapshot(JSON.parse(JSON.stringify(encode(items)))));
    assert.equal(undo(copy[0]), undefined);
    assert.equal(copy[0].qty, 2);
    assert.equal(copy[1].qty, 16);
    assert.equal(copy[0].expiry, '2099-11-05');
    assert.equal(copy[1].expiry, '2099-12-03');
    assert.equal(undo(copy[1]), undefined);
    assert.equal(copy[1].qty, 0);
    assert.deepEqual(copy[0].history, legacy.history);
});

test('quantity limits, history cap and expiry checks', () => {
    const [milk] = decode(snapshot(legacy));
    assert.ok(record(milk, -3));
    assert.ok(record(milk, 100));
    milk.expiry = '2000-01-01';
    assert.ok(record(milk, -1));
    milk.expiry = today();
    assert.equal(daysLeft(milk), 0);
    assert.equal(record(milk, -1), undefined);
    for (let i = 0; i < 52; i++) record(milk, 2);
    assert.equal(milk.history.length, 50);
    assert.equal(milk.qty, 105);
    milk.qty = 10000;
    assert.ok(record(milk, 1));
    assert.equal(milk.qty, 10000);
});

test('reject malformed dates and invalid cookie data', () => {
    for (const expiry of ['2026-02-29', '2026-04-31', 'yesterday', null, 123]) {
        assert.equal(validData({ ...legacy, milkExpiry: expiry }), false);
        assert.equal(validData({ ...legacy, cookie: { qty: 2, history: [], expiry } }), false);
    }
    for (const cookie of [null, {}, { qty: -1, history: [] }, { qty: 2, history: [null] }]) {
        assert.equal(validData({ ...legacy, cookie }), false);
    }
});
