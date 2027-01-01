// Makes the .env file for a new copy of the app, with fresh secrets. It never changes an existing one.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

if (existsSync(".env")) {
  console.error("There is already a .env file, so nothing was changed. Losing its keys would mean adding your Garmin key again.");
  process.exit(1);
}
const values = {
  NEXTAUTH_SECRET: randomBytes(32).toString("base64"),
  GARMIN_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
  CRON_SECRET: randomBytes(32).toString("hex"),
  // Blank means open while developing and closed in production.
  ALLOW_PUBLIC_REGISTRATION: "",
};
let text = readFileSync(".env.example", "utf8");
for (const [name, value] of Object.entries(values)) text = text.replace(new RegExp(`^${name}=.*$`, "m"), () => `${name}="${value}"`);
writeFileSync(".env", text, { mode: 0o600 });
console.log("Made .env with new secret keys. Next, open it and set DATABASE_URL to your PostgreSQL address.");
