// The vendor that is said after a part's name.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ENTRIES, entry } from "../../src/catalogue/catalogue.ts";
import { vendorOf } from "../../src/catalogue/vendor.ts";

test("a vendor is said only where the name does not say it already", () => {
  assert.equal(vendorOf(entry("redis")), undefined);
  assert.equal(vendorOf(entry("aws-s3")), undefined, "Amazon S3");
  assert.equal(vendorOf(entry("k8s-ing")), "Kubernetes");
  const byName = (name) => ENTRIES.find((e) => e.name === name);
  assert.equal(vendorOf(byName("Cloud Run")), "Google Cloud");
  assert.equal(vendorOf(byName("Elastic Load Balancing")), "AWS");
  assert.equal(vendorOf(byName("Harbor")), "CNCF");
});
test("parts of the same name are told apart by it", () => {
  const said = ENTRIES.map((e) => `${e.name}, ${vendorOf(e) ?? ""}`);
  assert.equal(new Set(said).size, said.length);
});
