/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@tripswipe/shared'],
  experimental: {
    serverComponentsExternalPackages: ['@tripswipe/shared'],
  },
};

module.exports = nextConfig;
