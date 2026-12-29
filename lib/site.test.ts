import assert from "node:assert/strict";
import test from "node:test";
import { isPolicyComplete, isPolicyVisible, type PolicyFacts } from "./site";

const complete: PolicyFacts = {
  effectiveDate: "1 January 2027",
  operatorName: "Example Operator",
  operatorAddress: "Example Street 1",
  contactEmail: "privacy@example.com",
  backupRetention: "7 days",
};

test("a policy with every fact filled in is published", () => {
  assert.equal(isPolicyComplete(complete), true);
  assert.equal(isPolicyVisible(complete, "production"), true);
});

test("a missing or blank fact keeps the policy out of production", () => {
  for (const key of Object.keys(complete) as Array<keyof PolicyFacts>) {
    for (const value of [null, " "]) {
      const facts = { ...complete, [key]: value };
      assert.equal(isPolicyVisible(facts, "production"), false, key);
      assert.equal(isPolicyVisible(facts, "development"), true, key);
    }
  }
});
