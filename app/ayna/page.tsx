import LiveTvPortal from "@/components/LiveTvPortal";

export const metadata = {
  title: "Ayna — Biostar TV World",
  description: "Stream live Ayna OTT TV channels online in HD.",
};

export default function AynaPage() {
  return <LiveTvPortal portalType="ayna" />;
}
