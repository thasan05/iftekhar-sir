/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Database drivers use dynamic requires and ship WebAssembly; let Node load
  // them at runtime instead of bundling them.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  // Uploads go through a server action, which allows 1 MB unless told otherwise.
  // The upload limit itself is in lib/uploadLimit.ts.
  experimental: {
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  // Pin the workspace root so Turbopack never walks up past the project folder
  // looking for a lockfile.
  turbopack: {
    root: import.meta.dirname,
  },
};

export default nextConfig;
