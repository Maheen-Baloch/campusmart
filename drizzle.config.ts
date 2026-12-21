import { defineConfig } from "drizzle-kit";
import { config } from "dotenv";

config({ path: ".env.local" });
config();

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // Migrations must use a direct (non-pooled) connection when one is available.
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
