module.exports = {
  extends: "expo",
  ignorePatterns: ["dist/", "node_modules/"],
  env: {
    es2021: true,
    browser: true,
    node: true,
  },
  globals: {
    setTimeout: "readonly",
    clearTimeout: "readonly",
  },
  overrides: [
    {
      files: ["__tests__/**/*.{js,jsx,ts,tsx}"],
      env: {
        jest: true,
        node: true,
      },
    },
  ],
};
