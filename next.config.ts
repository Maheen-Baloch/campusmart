import type { NextConfig } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const isProd = process.env.NODE_ENV === "production";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  ...(isProd ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }] : []),
];

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    // Vendors may upload up to 5 images of 2 MB each in one Server Action request (default limit is 1 MB).
    serverActions: { bodySizeLimit: "11mb" },
  },
  // Cache Components: `use cache`, <Suspense>-based partial prerendering, instant navigations.
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Local /files/* uploads and /public images need no configuration. Add the host of your
    // object storage (S3 / Cloudinary / Vercel Blob) here when you move uploads off local disk.
    remotePatterns: [
      { protocol: new URL(siteUrl).protocol.replace(":", "") as "http" | "https", hostname: new URL(siteUrl).hostname, ...(new URL(siteUrl).port ? { port: new URL(siteUrl).port } : {}), pathname: "/files/**" },
      { protocol: "https", hostname: "**.public.blob.vercel-storage.com" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
    formats: ["image/avif", "image/webp"],
  },
  async redirects() {
    return [
      // Legacy URLs (permanent): old product links and an old help path.
      { source: "/shop/:id(\\d+)", destination: "/products/:id", permanent: true },
      { source: "/old-help/:path*", destination: "/help/:path*", permanent: true },
      // Convenience: /vendor lands on the dashboard (temporary, role-dependent target).
      { source: "/vendor", destination: "/vendor/dashboard", permanent: false },
    ];
  },
  async rewrites() {
    return [
      // Short, shareable store URLs: /s/campus-electronics  ->  /vendors/campus-electronics
      { source: "/s/:slug", destination: "/vendors/:slug" },
    ];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
