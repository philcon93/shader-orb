import { defineConfig, globalIgnores } from "eslint/config";
import { node, react } from "@philcon93/eslint-config-babel";

export default defineConfig([
  ...react,
  {
    files: ["scripts/**/*.{js,mjs}"],
    ...node[0],
  },
  globalIgnores(["dist/**", "node_modules/**", "screenshots/**", "screenshots-out/**"]),
]);
