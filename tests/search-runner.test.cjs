require("./load-typescript.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { SearchRunner } = require("../src/search-runner.ts");

const doctors = [{ id: "a", name: "Первый врач" }, { id: "b", name: "Второй врач" }];
const options = { lpuId: "clinic", doctors, profile: { id: "patient" }, notBefore: Date.now() + 60000 };
const slot = (id, offset) => ({ id, visitStart: new Date(options.notBefore + offset).toISOString() });
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
const flush = () => new Promise(resolve => setImmediate(resolve));

function create(t, overrides = {}) {
    const updates = [], bookings = [];
    const runner = new SearchRunner({
        getAppointments: async () => [],
        bookAppointment: async (...args) => { bookings.push(args); return { status: "success", message: "Готово" }; },
        onUpdate: state => updates.push(state), intervalMs: 15, ...overrides,
    });
    t.after(() => runner.dispose());
    return { runner, updates, bookings };
}

test("chooses the earliest appointment across all selected doctors, ignoring earlier dates and invalid times", async t => {
    const calls = [];
    const { runner, updates, bookings } = create(t, { getAppointments: async (_, id) => {
        calls.push(id);
        return id === "a" ? [slot("later", 60000)] : [slot("too-early", -1), { id: "invalid", visitStart: "invalid" }, slot("earliest", 1000)];
    } });
    runner.start(options);
    await flush();
    assert.deepEqual(calls, ["a", "b"]);
    assert.equal(bookings.length, 1);
    assert.equal(bookings[0][2].id, "earliest");
    assert.equal(updates.at(-1).candidate.doctor.id, "b");
    assert.equal(updates.at(-1).phase, "success");
});

test("only queries selected doctors", async t => {
    const calls = [];
    const { runner, bookings } = create(t, { getAppointments: async (_, id) => { calls.push(id); return [slot("chosen", 1000)]; } });
    runner.start({ ...options, doctors: [doctors[1]] });
    await flush();
    assert.deepEqual(calls, ["b"]);
    assert.equal(bookings.length, 1);
});

test("cancel aborts an in-flight request and prevents booking even when the request ignores abort", async t => {
    const pending = deferred(); let signal;
    const { runner, bookings, updates } = create(t, { getAppointments: (_, __, value) => { signal = value; return pending.promise; } });
    runner.start(options);
    assert.equal(runner.cancel(), true);
    assert.equal(signal.aborted, true);
    const count = updates.length;
    pending.resolve([slot("stale", 1000)]);
    await flush();
    assert.equal(bookings.length, 0);
    assert.equal(updates.length, count);
});

test("a new search suppresses stale results from the previous search", async t => {
    const pending = deferred(); let calls = 0;
    const { runner, bookings } = create(t, { getAppointments: async () => ++calls === 1 ? pending.promise : [slot("new", 1000)] });
    runner.start(options);
    runner.start({ ...options, doctors: [doctors[1]] });
    await flush();
    pending.resolve([slot("old", 100)]);
    await flush();
    assert.equal(bookings.length, 1);
    assert.equal(bookings[0][2].id, "new");
});

test("slow requests do not overlap polling cycles", async t => {
    const pending = deferred(); let calls = 0;
    const { runner } = create(t, { getAppointments: async () => { calls++; return pending.promise; } });
    runner.start({ ...options, doctors: [doctors[0]] });
    await delay(45);
    assert.equal(calls, 1);
    runner.cancel(); pending.resolve([]);
});

test("cancelling the scheduled next poll stops all future requests", async t => {
    let calls = 0;
    const { runner } = create(t, { getAppointments: async () => { calls++; return []; } });
    runner.start({ ...options, doctors: [doctors[0]] });
    await flush(); runner.cancel(); await delay(45);
    assert.equal(calls, 1);
});

test("booking cannot be interrupted or started twice and unknown outcomes are never retried automatically", async t => {
    const pending = deferred(); let bookings = 0;
    const { runner, updates } = create(t, {
        getAppointments: async () => [slot("found", 1000)],
        bookAppointment: async () => { bookings++; return pending.promise; },
    });
    runner.start(options); await flush();
    assert.equal(runner.isBooking, true);
    assert.equal(runner.cancel(), false);
    runner.start(options);
    assert.equal(bookings, 1);
    pending.resolve({ status: "unknown", message: "Проверьте посещения" });
    await flush(); await delay(45);
    assert.equal(bookings, 1);
    assert.equal(runner.isBooking, false);
    assert.equal(updates.at(-1).phase, "error");
});

test("one unavailable doctor does not hide an appointment at another doctor", async t => {
    const { runner, bookings } = create(t, { getAppointments: async (_, id) => {
        if (id === "a") throw new Error("Network failure");
        return [slot("available", 1000)];
    } });
    runner.start(options); await flush();
    assert.equal(bookings[0][2].id, "available");
});

test("failed requests are reported as errors rather than an empty schedule", async t => {
    const { runner, updates, bookings } = create(t, { getAppointments: async () => { throw new Error("Network failure"); } });
    runner.start(options); await flush(); runner.cancel();
    assert.match(updates.at(-1).message, /Не удалось проверить врачей: 2 из 2/);
    assert.equal(bookings.length, 0);
});

test("slots which expire while other doctors are checked are excluded before booking", async t => {
    const now = Date.now(); let clock = now;
    t.mock.method(Date, "now", () => clock);
    const { runner, bookings } = create(t, { getAppointments: async (_, id) => {
        if (id === "a") return [{ id: "expired", visitStart: new Date(now + 1000).toISOString() }, { id: "future", visitStart: new Date(now + 9000).toISOString() }];
        clock = now + 5000; return [];
    } });
    runner.start({ ...options, notBefore: now }); await flush();
    assert.equal(bookings[0][2].id, "future");
});
