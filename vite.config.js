import { defineConfig } from "vite";
import { vitePlugin as remix } from "@remix-run/dev";
import tsconfigPaths from "vite-tsconfig-paths";

const normalizePublicUrl = (rawUrl) => {
  if (!rawUrl) {
    return null;
  }

  const value = rawUrl.trim();

  if (!value) {
    return null;
  }

  try {
    return new URL(value.includes("://") ? value : `https://${value}`);
  } catch {
    return null;
  }
};

const publicUrl = normalizePublicUrl(
  process.env.SHOPIFY_APP_URL ||
    process.env.VERCEL_PROJECT_PRODUCTION_URL ||
    process.env.VERCEL_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    process.env.HOST,
);
const publicHost = publicUrl?.hostname;

export default defineConfig({
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts: true,
    origin: publicUrl?.origin || "http://localhost:3000",

    hmr: {
      protocol: publicHost ? "wss" : "ws",
      host: publicHost || "localhost",
      clientPort: publicHost ? 443 : 3000,
    },
  },
  plugins: [
    remix({
      future: {
        v3_fetcherPersist: true,
        v3_relativeSplatPath: true,
        v3_throwAbortReason: true,
        v3_lazyRouteDiscovery: true,
        v3_singleFetch: true,
        v3_routeConfig: true,
      },
    }),
    tsconfigPaths(),
  ],
});
