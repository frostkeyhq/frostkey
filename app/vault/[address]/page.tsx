import type { Metadata } from "next";
import { readVault } from "@/lib/chain/explorer";
import { VaultExplorer } from "@/components/vault-explorer";
import "../../glacier.css";

export const dynamic = "force-dynamic";
export async function generateMetadata({ params }: { params: Promise<{ address: string }> }): Promise<Metadata> {
  const { address } = await params;
  return { title: `Vault ${address.slice(0, 8)}…`, description: "A Frostkey vault on Robinhood Chain, read live from the chain." };
}

export default async function VaultPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  try { return <VaultExplorer v={await readVault(address)} query={address}/>; }
  catch (e) { return <VaultExplorer query={address} error={e instanceof Error ? e.message.split("\n")[0] : "Could not read Robinhood Chain. Try again in a moment."}/>; }
}
