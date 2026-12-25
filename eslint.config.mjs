import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

export default defineConfig([
  ...next,
  ...ts,
  globalIgnores([".next/**", ".open-next/**", ".wrangler/**", "next-env.d.ts"]),
  {
    // Ước lượng tham số và worker chỉ chạy ở máy chủ: không được lọt vào mã web hay lõi engine.
    files: ["{app,components,lib}/**/*.{ts,tsx}", "packages/engine/!(fit)/**/*.ts", "packages/mystic/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", {
        patterns: ["**/engine/fit", "**/engine/fit/**", "**/fit/**", "**/worker/**"],
        paths: [{ name: "next/link", message: "Dùng @/components/Link: next/link tải trước mọi liên kết trên màn hình, tốn hạn lượt chạy của Workers." }],
      }],
    },
  },
  { files: ["components/Link.tsx"], rules: { "no-restricted-imports": "off" } },
]);
