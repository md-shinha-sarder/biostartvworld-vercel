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
          source: "/biostartvworld.m3u",
          destination: "/api/py_playlist?type=biostartvworld&format=m3u",
        },
        {
          source: "/akashgo.m3u",
          destination: "/api/py_playlist?type=akashgo&format=m3u",
        },
        {
          source: "/akashgo/akashgo.m3u",
          destination: "/api/py_playlist?type=akashgo&format=m3u",
        },
        {
          source: "/akash_clean.m3u",
          destination: "/api/py_playlist?type=akashgo&format=m3u",
        },
        {
          source: "/akashgolive.m3u",
          destination: "/api/py_playlist?type=akashgolive&format=m3u",
        },
        {
          source: "/akash_live.m3u",
          destination: "/api/py_playlist?type=akashgolive&format=m3u",
        },
        {
          source: "/akash_live_clean.m3u",
          destination: "/api/py_playlist?type=akashgolive&format=m3u",
        },
        {
          source: "/aynaott.m3u",
          destination: "/api/py_playlist?type=aynaott&format=m3u",
        },
        {
          source: "/ayna/aynaott.m3u",
          destination: "/api/py_playlist?type=aynaott&format=m3u",
        },
        {
          source: "/toffee.m3u",
          destination: "/api/py_playlist?type=toffee&format=m3u",
        },
        {
          source: "/iptv.m3u",
          destination: "/api/py_playlist?type=iptv&format=m3u",
        },
        {
          source: "/sports-live.m3u",
          destination: "/api/py_playlist?type=sports-live&format=m3u",
        },
        {
          source: "/sports.m3u",
          destination: "/api/py_playlist?type=sports&format=m3u",
        },
        {
          source: "/ind.m3u",
          destination: "/api/py_playlist?type=ind&format=m3u",
        },
        {
          source: "/roarzone.m3u",
          destination: "/api/py_playlist?type=roarzone&format=m3u",
        },
      ],
    };
  },
};

export default nextConfig;
