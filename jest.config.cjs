const transform = { "^.+\\.tsx?$": "ts-jest" };

module.exports = {
  projects: [
    {
      displayName: "unit",
      testEnvironment: "node",
      testMatch: ["<rootDir>/**/*.spec.ts"],
      testPathIgnorePatterns: ["/node_modules/", "/dist/", "\\.e2e-spec\\.ts$"],
      transform,
    },
    {
      displayName: "e2e",
      testEnvironment: "node",
      testMatch: ["<rootDir>/apps/api/test/**/*.e2e-spec.ts"],
      transform,
    },
  ],
};
