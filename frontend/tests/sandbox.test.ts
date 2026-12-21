import { test } from "node:test";
import assert from "node:assert/strict";
import { change, resetDemo, workspace } from "../src/lib/sandbox";
import { ApiError } from "../src/lib/api";
const brand = () => workspace("brand_admin");
const decide = (id: string) =>
  change("submissions/" + id + "/review", "PATCH", { status: "approved" });
test("visitor approvals and payments are idempotent and do not overcommit the example", () => {
  resetDemo();
  const [a, b] = brand().submissions;
  const count = brand().payouts.length;
  decide(a.id);
  decide(a.id);
  assert.equal(brand().payouts.length, count + 1);
  assert.throws(
    () => decide(b.id),
    (e: unknown) => e instanceof ApiError && e.code === "insufficient_budget",
  );
  assert.equal(brand().submissions[1].status, "submitted");
  const record = "payouts/" + brand().payouts[0].id + "/mark-paid";
  change(record, "PATCH", undefined);
  const paid = brand().payouts[0].paid_at;
  change(record, "PATCH", undefined);
  assert.equal(brand().payouts[0].paid_at, paid);
  assert.equal(brand().campaigns[0].spent_amount, "16.25");
});
test("creator sees their own submissions and a fresh reset gives new deadlines", () => {
  resetDemo();
  const first = brand().campaigns[0];
  assert.ok(Date.parse(first.deadline) > Date.now());
  assert.equal(
    workspace("creator").submissions.length,
    brand().submissions.length - 1,
  );
  resetDemo();
  assert.notEqual(brand().campaigns[0].id, first.id);
});
