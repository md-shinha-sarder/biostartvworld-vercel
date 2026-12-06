/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: false,
  images: {
    unoptimized: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          destination: "/site/index.html",
        },
        {
          source: "/akashgo",
          destination: "/site/akashgo.html",
        },
        {
          source: "/akashgo/",
          destination: "/site/akashgo.html",
        },
        {
          source: "/ayna",
          destination: "/site/ayna.html",
        },
        {
          source: "/ayna/",
          destination: "/site/ayna.html",
        },
      ],
      afterFiles: [
        {
          source: "/public/:path*",
          destination: "/:path*",
        },
        {
          source: "/favicon.ico",
          destination: "/images/favicon.png",
        },
        {
          source: "/akash_live.m3u",
          destination: "/akashgolive.m3u",
        },
        {
          source: "/akash_live_clean.m3u",
          destination: "/akashgolive.m3u",
        },
        {
          source: "/akash_clean.m3u",
          destination: "/akashgo.m3u",
        },
        {
          source: "/akashgo/akashgo.m3u",
          destination: "/akashgo.m3u",
        },
        {
          source: "/ayna/aynaott.m3u",
          destination: "/aynaott.m3u",
        },
      ],
    };
  },
};

export default nextConfig;
