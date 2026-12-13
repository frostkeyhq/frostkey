import type { Metadata } from "next";
import Workspace from "@/components/workspace";
import "../glacier.css";

export const metadata: Metadata = { title: "Workspace" };

export default function AppPage() {
  return <Workspace />;
}
