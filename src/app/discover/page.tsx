import type { Metadata } from "next";
import { DiscoverView } from "@/components/discover-view";

export const metadata: Metadata = { title: "கண்டறியுங்கள் · Discover", description: "Every Naatrisai section and utility in one place: briefing, live TV, markets, jobs, fact checks, alerts, followed stories and more.", alternates: { canonical: "/discover" } };

export default function DiscoverPage() { return <DiscoverView />; }
