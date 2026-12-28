import assert from "node:assert/strict";
import test from "node:test";

import {
  assertBindings,
  assertOptionalDnsHostnameBinding,
  withOptionalBindings,
} from "../scripts/deploy-bindings.mjs";

const base = [
  ["AI", "ai"],
  ["DB", "d1"],
  ["TELEGRAM_BOT_TOKEN", "secret_text"],
];
const host = ["KHERADVAR_PUBLIC_MEDIA_HOST", "plain_text"];

test("optional KHERADVAR media host keeps old deployment binding inventories valid", () => {
  const accepted = withOptionalBindings([base], [host]);
  assert.equal(accepted.length, 2);
  assert.doesNotThrow(() => assertBindings(
    base.map(([name, type]) => ({ name, type })),
    "pre-deploy",
    accepted,
  ));
  assert.doesNotThrow(() => assertBindings(
    [...base, host].map(([name, type]) => ({ name, type })),
    "pre-deploy",
    accepted,
  ));
});

test("optional media host can be absent for legacy text-only deployments", () => {
  assert.equal(assertOptionalDnsHostnameBinding([], host[0]), null);
});

test("configured media host must be a single canonical lowercase DNS hostname", () => {
  assert.equal(assertOptionalDnsHostnameBinding([
    { name: host[0], type: "plain_text", text: "media.farasoo.cv" },
  ], host[0]), "media.farasoo.cv");

  for (const text of [
    "",
    " media.farasoo.cv",
    "MEDIA.FARASOO.CV",
    "media.farasoo.cv:443",
    "https://media.farasoo.cv",
    "127.0.0.1",
    "media.farasoo.cv/",
  ]) {
    assert.throws(() => assertOptionalDnsHostnameBinding([
      { name: host[0], type: "plain_text", text },
    ], host[0]));
  }
});

test("media host binding rejects duplicates and secret binding types", () => {
  assert.throws(() => assertOptionalDnsHostnameBinding([
    { name: host[0], type: "plain_text", text: "media.farasoo.cv" },
    { name: host[0], type: "plain_text", text: "media.farasoo.cv" },
  ], host[0]));
  assert.throws(() => assertOptionalDnsHostnameBinding([
    { name: host[0], type: "secret_text", text: "media.farasoo.cv" },
  ], host[0]));
});

test("unexpected Worker bindings still stop deployment", () => {
  const actual = [
    ...base.map(([name, type]) => ({ name, type })),
    { name: "UNREVIEWED_BINDING", type: "plain_text" },
  ];
  assert.throws(() => assertBindings(actual, "pre-deploy", withOptionalBindings([base], [host])));
});

test("uploaded version inventories preserve the optional media host without broadening allowlists", () => {
  const accepted = withOptionalBindings([base], [host]);
  assert.doesNotThrow(() => assertBindings(
    [...base, host].map(([name, type]) => ({ name, type })),
    "uploaded-version",
    accepted,
  ));
  assert.throws(() => assertBindings(
    [...base, host, ["UNREVIEWED_BINDING", "plain_text"]]
      .map(([name, type]) => ({ name, type })),
    "uploaded-version",
    accepted,
  ));
});
