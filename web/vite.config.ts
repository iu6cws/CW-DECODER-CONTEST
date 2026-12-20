import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  resolve: {
    conditions: ["onnxruntime-web-use-extern-wasm"],
  },
  optimizeDeps: {
    include: ["onnxruntime-web", "onnxruntime-web/wasm"],
  },
  plugins: [react()],
  base: "./",
  assetsInclude: ["**/*.onnx"],
  worker: {
    format: "es",
  },
});
