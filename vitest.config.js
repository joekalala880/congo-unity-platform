import { defineConfig } from "vitest/config";

// Separate from vite.config.js's build/dev setup on purpose — these tests
// run against the Firebase Emulator Suite in Node, not in a browser, and
// don't need the React plugin at all.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    testTimeout: 20000, // emulator round-trips are slower than in-memory unit tests
    hookTimeout: 20000,
    // Every test file uses the same hardcoded projectId ("congo-unity-test")
    // against one shared emulator instance. Running files in parallel (the
    // default) means one file's beforeEach clearFirestore() wipes data
    // another file just seeded mid-test — not a rules bug, but it produces
    // PERMISSION_DENIED/"Null value error"/transaction-lock failures that
    // look exactly like one. Serial execution is the safe fix; per-file
    // unique project IDs would let this run in parallel again later.
    fileParallelism: false,
  },
});
