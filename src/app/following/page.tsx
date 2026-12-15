import type { Metadata } from "next";
import { getAll } from "@/lib/news";
import { FollowingView } from "@/components/following-view";

export const revalidate = 300;
export const metadata: Metadata = { title: "பின்தொடரும் செய்திகள் · Followed stories", alternates: { canonical: "/following" }, robots: { index: false } };

export default async function FollowingPage() {
  const { articles } = await getAll();
  const pool = articles.map((a) => ({ ...a, summary: "", image: null, cluster: a.cluster?.slice(0, 10) }));
  return <FollowingView pool={pool} />;
}
