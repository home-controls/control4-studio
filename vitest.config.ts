import {defineConfig} from "vitest/config";

export default defineConfig({
    test: {
        include: ["test/**/*.test.ts"],
        environment: "node",
        // a test that runs a whole blueprint key by key takes 3 s here and over 5 s (the default limit) on a busy runner
        testTimeout: 20_000,
    },
});
