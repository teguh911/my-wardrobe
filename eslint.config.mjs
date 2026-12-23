import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [...next, ...ts, { rules: { "@next/next/no-img-element": "off", "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }] } }, { ignores: [".next/**", "data/**", "next-env.d.ts"] }];
export default config;
