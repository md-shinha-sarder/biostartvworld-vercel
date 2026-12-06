import type { Metadata } from "next";
import "@/style.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://biostartvworld.xyz"),
  title: "Biostar TV World — Watch Live TV & Sports Free HD",
  description:
    "Watch free HD live TV, sports, news, cricket, football, and entertainment channels online on mobile and PC at Biostar TV World.",
  keywords: [
    "Biostar TV World",
    "biostartvworld.xyz",
    "live tv",
    "free live tv",
    "hd live streaming",
    "sports live",
    "cricket live",
    "iptv",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
  },
  openGraph: {
    title: "Biostar TV World — Watch Live TV & Sports Free HD",
    description:
      "Watch free HD live TV, sports, news, cricket, football, and entertainment channels online on mobile and PC at Biostar TV World.",
    url: "https://biostartvworld.xyz/",
    siteName: "Biostar TV World",
    type: "website",
    images: [
      {
        url: "/images/logo.png",
        alt: "Biostar TV World Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Biostar TV World — Watch Live TV & Sports Free HD",
    description:
      "Watch free HD live TV, sports, news, cricket, football, and entertainment channels online on mobile and PC at Biostar TV World.",
    images: ["/images/logo.png"],
  },
  icons: {
    icon: "/images/favicon.png",
    apple: "/images/logo.png",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://jwpsrv.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://ssl.p.jwpcdn.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link rel="dns-prefetch" href="https://jwpsrv.com" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
        />
        <script async src="https://jwpsrv.com/library/XpMfzFwiEeOfZhIxOQfUww.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
