/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    styledComponents: true,
  },
  typescript: {
    // Skip type checking during build - handled by CI
    ignoreBuildErrors: true,
  },
  eslint: {
    // Skip linting during build - handled by CI
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
