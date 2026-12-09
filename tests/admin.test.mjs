import test from "node:test";
import assert from "node:assert/strict";
import { isAdmin } from "../lib/admin.ts";

test("public requests cannot modify configuration", () => {
  const previous = process.env.ADMIN_API_TOKEN;
  try {
    delete process.env.ADMIN_API_TOKEN;
    assert.equal(isAdmin(new Request("https://example.com")), false);
    process.env.ADMIN_API_TOKEN = "server-only-token";
    assert.equal(isAdmin(new Request("https://example.com")), false);
    assert.equal(
      isAdmin(
        new Request("https://example.com", {
          headers: { "x-admin-token": "wrong-token" },
        }),
      ),
      false,
    );
    assert.equal(
      isAdmin(
        new Request("https://example.com", {
          headers: { "x-admin-token": "server-only-token" },
        }),
      ),
      true,
    );
  } finally {
    if (previous === undefined) delete process.env.ADMIN_API_TOKEN;
    else process.env.ADMIN_API_TOKEN = previous;
  }
});
