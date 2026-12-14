"use client";

// The engine, live: vault + decoder side by side (the decoder's intent is what the vault signs), and the exposure scanner.
// Same glacier language as the landing: an ice band on top, ruled paper below.
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { BatchScanner, DecoderPanel, ScannerForm, VaultPanel, type Tx } from "@/components/engine/panels";
import { BRAND } from "@/lib/brand";
import { BrandMark } from "@/components/brand-mark";
import { DEPLOY } from "@/lib/chain";
import { NavSocials } from "@/components/token-bar";

export default function Workspace() {
  const [tab, setTab] = useState<"vault" | "scan" | "batch">("vault");
  const [tx, setTx] = useState<Tx>({ to: "", value: "0", data: "" });
  useEffect(() => { if (location.hash === "#scan") setTab("scan"); if (location.hash === "#batch") setTab("batch"); }, []);
  return <div className="gl wsg">
    <header className="wsg-band"><div className="ice" aria-hidden="true"/><div className="frost" aria-hidden="true"/>
      <nav className="nav wrap"><a className="brand" href="/"><span className="logotile"><BrandMark size={30}/></span>{BRAND.name}</a>
        <div className="navr"><NavSocials/><a className="b ghost" href="/"><ArrowLeft size={14}/>&nbsp; Back to overview</a></div></nav>
      <div className="wrap wsg-head"><span className="tag light"><i/>v2 · live engine</span><h1>Your keys, in this tab.</h1>
        <p>Real BIP-39 → ML-DSA-65 + SLH-DSA key derivation, an offline calldata decoder and a live exposure scanner. Nothing you type leaves your browser except the address you scan.</p></div>
    </header>
    <main className="cream"><div className="wrap wsg-in">
      <div className="wsg-tabs" role="tablist">
        <button role="tab" aria-selected={tab === "vault"} className={tab === "vault" ? "on" : ""} onClick={() => setTab("vault")}>Vault + decoder</button>
        <button role="tab" aria-selected={tab === "scan"} className={tab === "scan" ? "on" : ""} onClick={() => setTab("scan")}>Exposure scanner</button>
        <button role="tab" aria-selected={tab === "batch"} className={tab === "batch" ? "on" : ""} onClick={() => setTab("batch")}>Batch scan</button>
        <a className="tablink" href="/vault">Vault explorer</a>
      </div>
      {tab === "vault"
        ? <div className="wsg-grid"><VaultPanel tx={tx}/><DecoderPanel tx={tx} setTx={setTx}/></div>
        : tab === "scan" ? <div className="wsg-scan"><section className="dash-card"><ScannerForm/></section></div>
        : <div className="wsg-scan"><section className="dash-card"><BatchScanner/></section></div>}
      <p className="fine wsg-foot">Keys live in memory and are wiped when you press Wipe or leave the page. Vault factory on Robinhood Chain: <a href={`${DEPLOY.explorer}/address/${DEPLOY.factory}`}>{DEPLOY.factory}</a>. Internally reviewed, not independently audited; start with small amounts.</p>
    </div></main>
  </div>;
}
