require("./load-typescript.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { parseRouteHash } = require("../src/route.ts");

test("normalizes clinic and speciality IDs from the site URL", () => {
    assert.deepEqual(parseRouteHash("#" + encodeURIComponent(JSON.stringify([{ district: "1" }, { lpu: 42 }, { speciality: "3" }]))), { lpu: "42", speciality: "3" });
});

test("ignores malformed URLs and non-object route entries", () => {
    for (const hash of ["", "#%", "#{}", "#null", "#null-speciality-lpu"]) assert.deepEqual(parseRouteHash(hash), {});
    assert.deepEqual(parseRouteHash('#[null,4,{"lpu":{}},{"speciality":""}]'), {});
});
