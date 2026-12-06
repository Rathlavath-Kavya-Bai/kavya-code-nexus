import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { CERTIFICATES, INTERNSHIP_CERTIFICATE_KEYS } from "./portfolio-data";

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
});