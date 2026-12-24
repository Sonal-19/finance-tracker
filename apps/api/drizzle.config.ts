import { defineConfig } from "drizzle-kit";

import { DATABASE_URL } from "./src/env";

export default defineConfig({
  schema: "./src/db/schema/index.ts",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: DATABASE_URL,
  },
});
