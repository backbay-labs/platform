/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    styledComponents: true,
  },
  typescript: {
    // Type checking skipped during build - handled by CI
    ignoreBuildErrors: true,
  },
  async rewrites() {
    const bffUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8081";
    return [
      // Proxy /api/v1/* to BFF (except Next.js API routes like /api/lens/*)
      {
        source: "/api/v1/:path*",
        destination: `${bffUrl}/api/v1/:path*`,
      },
      // Proxy WebSocket routes
      {
        source: "/ws/:path*",
        destination: `${bffUrl}/ws/:path*`,
      },
    ];
  },
};

export default nextConfig;
