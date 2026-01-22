/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    styledComponents: true,
  },
  typescript: {
    // Skip type checking during build - handled by CI
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
