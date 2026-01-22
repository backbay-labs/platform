/** @type {import('next').NextConfig} */
const nextConfig = {
  compiler: {
    styledComponents: true,
  },
  typescript: {
    // Type checking skipped during build - handled by CI
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
