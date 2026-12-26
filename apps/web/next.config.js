/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@asl/shared'],
  images: {
    unoptimized: true,
  },
};

module.exports = nextConfig;
