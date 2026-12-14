import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { isAddress } from "viem";
import { VaultExplorer } from "@/components/vault-explorer";
import "../glacier.css";

export const metadata: Metadata = { title: "Vault explorer", description: "Read any Frostkey vault on Robinhood Chain: balance, keys, nonce and full history." };

export default async function VaultSearch({ searchParams }: { searchParams: Promise<{ address?: string }> }) {
  const q = ((await searchParams).address ?? "").trim();
  if (q && isAddress(q)) redirect(`/vault/${q}`);
  return <VaultExplorer query={q} error={q ? "That is not an address." : undefined}/>;
}
