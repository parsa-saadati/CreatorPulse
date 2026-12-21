import { test } from "node:test";
import assert from "node:assert/strict";
import { estimate, money, cents, type Terms } from "../src/lib/data";
import cases from "../../docs/payout-cases.json";
for (const sample of cases) {
  test(sample.name, () => {
    const calc = () => estimate(sample as Terms, sample.reported_views);
    if (sample.expected.error === "invalid_input") assert.throws(calc);
    else if (sample.expected.error === "insufficient_budget")
      assert.ok(calc() > cents(sample.remaining));
    else assert.equal(money(calc()), "$" + sample.expected.amount);
  });
}
