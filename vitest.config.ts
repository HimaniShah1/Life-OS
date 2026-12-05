import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const alias = { "@": fileURLToPath(new URL(".", import.meta.url)) };

export default defineConfig(async () => {
  const migrations = await readD1Migrations("migrations");
  return {
    resolve: { alias },
    test: {
      projects: [
        {
          resolve: { alias },
          test: { name: "unit", include: ["tests/*.test.ts", "tests/domain/**/*.test.ts", "tests/photos/**/*.test.ts", "tests/offline/**/*.test.ts", "tests/roadmap/**/*.test.ts", "tests/coach/**/*.test.ts"] },
        },
        {
          resolve: { alias },
          plugins: [
            cloudflareTest({
              miniflare: {
                compatibilityDate: "2026-11-01",
                compatibilityFlags: ["nodejs_compat"],
                d1Databases: ["DB"],
                r2Buckets: ["PHOTOS"],
                bindings: { TEST_MIGRATIONS: migrations },
              },
            }),
          ],
          test: {
            name: "db",
            include: ["tests/db/**/*.test.ts"],
            setupFiles: ["tests/db/setup.ts"],
          },
        },
      ],
    },
  };
});
