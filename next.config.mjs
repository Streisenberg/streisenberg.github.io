/** @type {import('next').NextConfig} */
const nextConfig = {
  // The site is exported as static files and served by GitHub Pages.
  output: "export",
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
