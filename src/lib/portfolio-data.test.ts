import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { CERTIFICATES, INTERNSHIP_CERTIFICATE_KEYS, PUBLIC_PORTFOLIO_ASSET_KEYS } from "./portfolio-data";

const storagePolicySql = readFileSync(
  new URL("../../drizzle/migrations/0002_secure_portfolio_file_access.sql", import.meta.url),
  "utf8",
);
const policies = new Map(
  [...storagePolicySql.matchAll(/CREATE POLICY "([^"]+)"([\s\S]*?);/gi)].map((match) => [match[1], match[0]]),
);

describe("certificate associations", () => {
  test("keeps exactly the five requested course certificates, without Salesforce", () => {
    assert.deepEqual(CERTIFICATES.map(c => c.id), [
      "python-infosys", "dbms-nptel", "js-simplilearn", "html-udemy", "servicenow-welcome",
    ]);
  });

  test("keeps both internship completion files separate from course certificates", () => {
    assert.deepEqual(INTERNSHIP_CERTIFICATE_KEYS, {
      servicenow: "internship-servicenow", salesforce: "internship-salesforce",
    });
    const keys = [...CERTIFICATES.map(c => `certificate-${c.id}`), ...Object.values(INTERNSHIP_CERTIFICATE_KEYS)];
    assert.equal(new Set(keys).size, 7);
  });

  test("only configured portfolio assets receive public signed links", () => {
    assert.deepEqual(PUBLIC_PORTFOLIO_ASSET_KEYS, [
      "resume",
      "profilePhoto",
      "certificate-python-infosys",
      "certificate-dbms-nptel",
      "certificate-js-simplilearn",
      "certificate-html-udemy",
      "certificate-servicenow-welcome",
      "internship-servicenow",
      "internship-salesforce",
    ]);
    assert.equal(PUBLIC_PORTFOLIO_ASSET_KEYS.includes("unlisted-file"), false);
  });

  for (const [policyName, action] of [
    ["Portfolio owner can read files", "SELECT"],
    ["Portfolio owner can upload files", "INSERT"],
    ["Portfolio owner can replace files", "UPDATE"],
    ["Portfolio owner can remove files", "DELETE"],
  ] as const) {
    test(`${action} is restricted to the portfolio owner and their files`, () => {
      const policy = policies.get(policyName);
      assert.ok(policy, `Missing storage policy: ${policyName}`);
      assert.match(policy, new RegExp(`FOR\\s+${action}`, "i"));
      assert.match(policy, /TO\s+authenticated/i);
      assert.doesNotMatch(policy, /TO\s+anon/i);
      assert.match(policy, /bucket_id\s*=\s*'portfolio-files'/i);
      assert.match(policy, /owner_id\s*=\s*\(SELECT auth\.uid\(\)::text\)/i);
      assert.match(policy, /kavyabairathlavath@gmail\.com/i);
    });
  }
});