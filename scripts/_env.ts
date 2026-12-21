import { config } from "dotenv";

// Load .env.local first (Next.js convention), then .env. Imported first by every script.
config({ path: ".env.local" });
config();
