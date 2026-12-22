import type { NextConfig } from "next";

// R2 bucket holding the library's book files, which are too big for the repo. Filled by
// scripts/library/upload-books.mjs.
const LIBRARY_FILES = "https://files.deasil.org/library";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'live.staticflickr.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
      },
      {
        protocol: 'https',
        hostname: '*.smugmug.com',
      },
      {
        protocol: 'https',
        hostname: '*.rackcdn.com',
      },
    ],
  },
  async redirects() {
    return [
      // The list of books is part of the inspirations page; the books themselves stay at /library/<slug>.
      { source: "/library", destination: "/inspirations#tags=book", permanent: false },
      // The photo pages moved from /photos to /photography.
      { source: "/photos", destination: "/photography", permanent: true },
      { source: "/photos/:path*", destination: "/photography/:path*", permanent: true },
    ];
  },
  async rewrites() {
    // Only reached when the file isn't in public/library, so local copies win in development.
    return [
      { source: "/library/index.json", destination: `${LIBRARY_FILES}/index.json` },
      { source: "/library/:slug/:file+", destination: `${LIBRARY_FILES}/:slug/:file+` },
    ];
  },
  webpack(config) {
    config.module.rules.push({
      test: /\.svg$/i,
      issuer: /\.[jt]sx?$/,
      use: ['@svgr/webpack'],
    });

    return config;
  },
};

export default nextConfig;
