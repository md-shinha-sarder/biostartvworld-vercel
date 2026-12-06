import LiveTvPortal from "@/components/LiveTvPortal";

export const metadata = {
  title: "AKASH GO — Biostar TV World",
  description: "Stream live AKASH GO TV channels online in HD.",
};

export default function AkashGoPage() {
  return <LiveTvPortal portalType="akashgo" />;
}
