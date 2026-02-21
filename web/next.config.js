/** @type {import('next').NextConfig} */
const internalApiOrigin = process.env.NEXT_INTERNAL_API_BASE_URL || "http://localhost:5000";

const nextConfig = {
  experimental: { serverActions: { allowedOrigins: [] } },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${internalApiOrigin}/api/:path*`,
      },
    ];
  },
};

module.exports = nextConfig;
