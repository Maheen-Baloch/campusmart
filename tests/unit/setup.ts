import { config } from "dotenv";

config({ path: ".env.local" });
process.env.SESSION_SECRET ??= "test-secret-test-secret-test-secret-123456";
