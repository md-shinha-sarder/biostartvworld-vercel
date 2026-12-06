import type { Metadata } from "next";
import "@/style.css";

export const metadata: Metadata = {
  title: "Biostar TV World",
  description: "Stream live TV channels online for free in HD.",
  openGraph: {
    title: "Biostar TV World",
    description: "Stream live TV channels online for free in HD.",
    type: "website",
  },
  icons: {
    icon: "/public/images/favicon.png",
    apple: "/public/images/logo.png",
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
        <script src="https://jwpsrv.com/library/XpMfzFwiEeOfZhIxOQfUww.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}
