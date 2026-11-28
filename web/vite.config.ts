import preact from "@preact/preset-vite";
import {defineConfig} from "vite";

// Relative asset paths: the page lives under Home Assistant's Ingress path. `npm run dev` proxies the API to the
// demo server (npm run demo, port 8099).
export default defineConfig({
    root: import.meta.dirname,
    base: "./",
    plugins: [preact()],
    build: {
        outDir: "../control4_studio/app/static",
        emptyOutDir: true,
        target: "es2022",
        assetsInlineLimit: 0,
    },
    server: {
        port: 5173,
        proxy: {"/api": "http://127.0.0.1:8099"},
    },
});
