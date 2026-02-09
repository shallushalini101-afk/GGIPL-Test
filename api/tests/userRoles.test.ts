import { strict as assert } from "node:assert";
import test from "node:test";
import { createUserSchema } from "../src/validators/users";

const baseUser = {
  name: "Alice Admin",
  email: "alice@example.com",
  password: "secret123",
  phone: "+919876543210",
};

test("Create user allows ADMIN role", () => {
  const parsed = createUserSchema.safeParse({ ...baseUser, role: "ADMIN" });
  assert.equal(parsed.success, true);
});

test("Create user allows SUPER_ADMIN role", () => {
  const parsed = createUserSchema.safeParse({ ...baseUser, role: "SUPER_ADMIN" });
  assert.equal(parsed.success, true);
});

test("Create user allows USER role", () => {
  const parsed = createUserSchema.safeParse({ ...baseUser, role: "USER" });
  assert.equal(parsed.success, true);
});
