import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep Next.js dev tooling from adding generated instructions to AGENTS.md.
  agentRules: false,
  // Self-contained server bundle for the Docker image (see Dockerfile).
  output: "standalone",
  // The dev badge sat on top of the scan page's thumb-reach buttons; errors still open the overlay.
  devIndicators: false,
  // Keep server components server-only; prevent accidental client leakage.
  // serverExternalPackages ensures the postgres driver is never bundled for the browser.
  serverExternalPackages: ["postgres", "onnxruntime-node"],
  // Let a phone open the dev server through a VS Code dev tunnel (HTTPS is needed for the camera).
  allowedDevOrigins: ["*.devtunnels.ms", "*.*.devtunnels.ms"],
  async headers() {
    return [
      ...["/verify", "/scan/:path*", "/scan-test"].map((source) => ({
        // Cross-origin isolation lets WebAssembly use several threads for on-phone recognition.
        // The page loads nothing from other origins, so these headers do not break it.
        source,
        headers: [
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
        ],
      })),
      {
        // Worker scripts must carry the same isolation headers as the page that starts them.
        source: "/ort/:path*",
        headers: [
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/_next/static/media/:path*",
        headers: [
          { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
