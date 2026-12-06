import LiveTvPortal from "@/components/LiveTvPortal";

export const metadata = {
  title: "Biostar TV World",
  description: "Stream live TV channels online for free in HD.",
};

export default function HomePage() {
  return <LiveTvPortal portalType="biostartvworld" />;
}
