import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /**
   * Devices on the local network that may request dev assets.
   *
   * Next refuses cross-origin requests to `/_next/*` in development unless the
   * origin is listed here. Reaching the dev server from a phone by LAN address
   * therefore serves the server-rendered HTML perfectly while the client bundle
   * is refused — the page looks right and nothing works. Buttons do nothing,
   * forms post natively and clear themselves, and there is no error on screen
   * to explain any of it.
   *
   * Development only; it has no effect on a production build.
   */
  allowedDevOrigins: ["192.168.1.237", "*.local", "*.lan"],

  // No "X-Powered-By: Next.js" advert on every response.
  poweredByHeader: false,

  /**
   * Security headers on every response. The app must never be shown inside
   * another site (a page that frames it could trick a tap on "delete"), the
   * browser must not guess file types, and forms only post back to us.
   * The microphone stays allowed for this site: the viva records answers.
   */
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
          },
        ],
      },
    ];
  },

  // `pg` uses dynamic requires that must not be bundled into the server build.
  serverExternalPackages: ["pg"],
  experimental: {
    // No server action takes files (uploads and audio go through route
    // handlers), so actions keep a small body limit: a script cannot post
    // megabytes of text to an action that forwards it to a paid model.
    serverActions: { bodySizeLimit: "1mb" },
  },
};

export default nextConfig;
