import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import { resolveGoogleSignIn } from "../google-sign-in";
import { getPrisma } from "../prisma";

// Needs a migrated PostgreSQL database in DATABASE_URL. Creates and removes its own accounts.
const database = getPrisma();
const users: string[] = [];
const closed = { linkUserId: null, registrationOpen: false };
const open = { linkUserId: null, registrationOpen: true };

async function account() {
  const email = `google-${randomUUID()}@example.test`;
  const { id } = await database.user.create({ data: { email, passwordHash: "hash" } });
  users.push(id);
  return { id, email };
}
const person = (email = `google-${randomUUID()}@example.test`) =>
  ({ googleId: randomUUID(), email, emailVerified: true, name: "Test Person" });

after(async () => {
  await database.user.deleteMany({ where: { id: { in: users } } });
  await database.$disconnect();
});

test("adding Google keeps the same account, even with another email and while sign-ups are closed", async () => {
  const owner = await account();
  const google = person();
  assert.deepEqual(await resolveGoogleSignIn(database, google, closed), { ok: false, reason: "closed" });
  assert.deepEqual(await resolveGoogleSignIn(database, google, { ...closed, linkUserId: owner.id }), { ok: true, userId: owner.id });
  assert.deepEqual(await resolveGoogleSignIn(database, { ...google, email: "changed@example.test" }, closed), { ok: true, userId: owner.id });
  const saved = await database.user.findUniqueOrThrow({ where: { id: owner.id } });
  assert.equal(saved.email, owner.email);
  assert.equal(saved.passwordHash, "hash");
});

test("an email that matches an account never opens it", async () => {
  const owner = await account();
  const google = person(owner.email.toUpperCase());
  assert.deepEqual(await resolveGoogleSignIn(database, google, closed), { ok: false, reason: "closed" });
  assert.deepEqual(await resolveGoogleSignIn(database, google, open), { ok: false, reason: "email-in-use" });
  assert.equal(await database.signInIdentity.count({ where: { userId: owner.id } }), 0);
});

test("one Google account opens one account, and one account has one Google account", async () => {
  const [first, second] = [await account(), await account()];
  const google = person();
  await resolveGoogleSignIn(database, google, { ...closed, linkUserId: first.id });
  assert.deepEqual(await resolveGoogleSignIn(database, google, { ...closed, linkUserId: second.id }), { ok: false, reason: "taken" });
  assert.deepEqual(await resolveGoogleSignIn(database, person(), { ...closed, linkUserId: first.id }), { ok: false, reason: "taken" });
});

test("with sign-ups open, a new person gets one account without a password", async () => {
  const google = person();
  const results = await Promise.all([1, 2, 3].map(() => resolveGoogleSignIn(database, google, open)));
  const ids = new Set(results.map((result) => result.ok && result.userId));
  assert.equal(ids.size, 1);
  const [id] = ids;
  assert.ok(id);
  users.push(id);
  const saved = await database.user.findUniqueOrThrow({ where: { id } });
  assert.equal(saved.email, google.email);
  assert.equal(saved.passwordHash, null);
  await database.user.delete({ where: { id } });
  assert.equal(await database.signInIdentity.count({ where: { providerAccountId: google.googleId } }), 0);
});

test("an unconfirmed or missing email creates nothing", async () => {
  assert.deepEqual(await resolveGoogleSignIn(database, { ...person(), emailVerified: false }, open), { ok: false, reason: "unverified" });
  assert.deepEqual(await resolveGoogleSignIn(database, { ...person(), email: null }, open), { ok: false, reason: "unverified" });
});
