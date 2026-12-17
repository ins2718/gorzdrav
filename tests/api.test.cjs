require("./load-typescript.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { getDoctors, getAppointments, bookAppointment, validateProfile } = require("../src/api.ts");
const profile = { id: "p", lpu: "clinic", lastName: "Тест", firstName: "Тест", middleName: "", birthDate: "2000-01-02", email: "test@example.com" };

test("normalizes doctor IDs and removes duplicate entries", async t => {
    t.mock.method(global, "fetch", async () => Response.json({ success: true, result: [{ id: 42, name: "Врач" }, { id: "42", name: "Врач" }, { id: 43, name: "Другой врач" }] }));
    const doctors = await getDoctors("1", "2", new AbortController().signal);
    assert.deepEqual(doctors.map(doctor => doctor.id), ["42", "43"]);
});

test("API and HTTP errors are propagated instead of becoming an empty appointment list", async t => {
    t.mock.method(global, "fetch", async () => Response.json({ success: false, message: "Расписание недоступно" }));
    await assert.rejects(getAppointments("1", "2", new AbortController().signal), /Расписание недоступно/);
    t.mock.method(global, "fetch", async () => new Response("Error", { status: 503 }));
    await assert.rejects(getAppointments("1", "2", new AbortController().signal), /503/);
});

test("patient validation requires a server ID, never inventing a local patient ID", async t => {
    t.mock.method(global, "fetch", async () => Response.json({ success: true, result: null }));
    await assert.rejects(validateProfile(profile), /ID пациента/);
    t.mock.method(global, "fetch", async () => Response.json({ success: true, result: 123 }));
    assert.equal(await validateProfile(profile), "123");
});

test("booking supports a missing appointment number and includes the patient from the selected clinic", async t => {
    let payload;
    t.mock.method(global, "fetch", async (_, options) => { payload = JSON.parse(options.body); return Response.json({ success: true }); });
    const result = await bookAppointment("clinic", profile, { id: "slot", visitStart: "2099-01-01T12:00:00" });
    assert.equal(result.status, "success");
    assert.equal(payload.num, null);
    assert.equal(payload.patientId, "p");
    assert.equal(payload.lpuId, "clinic");
});

test("lost responses produce an unknown outcome; explicit server rejections remain distinct", async t => {
    t.mock.method(global, "fetch", async () => { throw new TypeError("Failed to fetch"); });
    const unknown = await bookAppointment("clinic", profile, { id: "slot" });
    assert.equal(unknown.status, "unknown");
    assert.match(unknown.message, /Предстоящие посещения/);
    t.mock.method(global, "fetch", async () => Response.json({ success: false, message: "Талон уже занят" }));
    assert.deepEqual(await bookAppointment("clinic", profile, { id: "slot" }), { status: "rejected", message: "Талон уже занят" });
});
