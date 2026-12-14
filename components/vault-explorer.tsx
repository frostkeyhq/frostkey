// Vault explorer page body: the ice band, a lookup box and (when given) one vault's live state and history.
import { ArrowLeft, ExternalLink } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { BrandMark } from "@/components/brand-mark";
import { NavSocials } from "@/components/token-bar";
import { DEPLOY } from "@/lib/chain";
import { FIRST_VAULT } from "@/lib/chain/proof";
import type { VaultView } from "@/lib/chain/explorer";

const sh = (h: string, a = 8, b = 6) => (h.length > a + b + 2 ? `${h.slice(0, a + 2)}…${h.slice(-b)}` : h);
const EV: Record<string, string> = { Initialized: "Vault created", Executed: "Signed transaction executed", Received: "ETH received", PrimaryKeyChanged: "Primary key rotated", RecoveryKeyChanged: "Recovery key changed" };

export function VaultExplorer({ v, error, query = "" }: { v?: VaultView; error?: string; query?: string }) {
  return <div className="gl wsg">
    <header className="wsg-band"><div className="ice" aria-hidden="true"/><div className="frost" aria-hidden="true"/>
      <nav className="nav wrap"><a className="brand" href="/"><span className="logotile"><BrandMark size={30}/></span>{BRAND.name}</a>
        <div className="navr"><NavSocials/><a className="b ghost" href="/app"><ArrowLeft size={14}/>&nbsp; Open the app</a></div></nav>
      <div className="wrap wsg-head"><span className="tag light"><i/>v2 · vault explorer</span><h1>Any vault, read from the chain.</h1>
        <p>State, keys and full history of a Frostkey vault on Robinhood Chain, read live from the public RPC. Nothing here can move funds.</p></div>
    </header>
    <main className="cream"><div className="wrap wsg-in">
      <form className="vx-search" action="/vault" method="get">
        <input className="eng-input mono" name="address" defaultValue={query} placeholder="0x… vault address" spellCheck={false} aria-label="Vault address"/>
        <button className="button button-dark" type="submit">Read vault</button>
      </form>
      {!v && !error && <p className="fine">Example: <a href={`/vault/${FIRST_VAULT.address}`}>the first mainnet vault {sh(FIRST_VAULT.address)}</a>. JSON for any vault: <span className="mono">/api/vault/&lt;address&gt;</span>.</p>}
      {error && <div className="eng-alert bad"><span>{error}</span></div>}
      {v && !v.isFrostkey && <div className="eng-alert bad"><span>{v.reason}</span></div>}
      {v?.isFrostkey && <section className="dash-card vx">
        <div className="dash-heading"><div><div className="kicker">FROSTKEY VAULT · ROBINHOOD CHAIN · VERIFIED IMPLEMENTATION</div><h2 className="mono vx-addr">{v.address}</h2></div>
          <a className="button button-light button-small" href={v.explorer} target="_blank" rel="noreferrer">Blockscout <ExternalLink size={12}/></a></div>
        <div className="vx-grid">
          <div><span>ETH BALANCE</span><b className="mono">{v.balanceEth}</b></div>
          {v.frost && <div><span>${v.frost.symbol} BALANCE</span><b className="mono">{Number(v.frost.balance).toLocaleString("en-US", { maximumFractionDigits: 4 })}</b></div>}
          <div><span>NONCE</span><b className="mono">{v.nonce}</b><small>signed transactions executed</small></div>
          <div><span>POLICY VERSION</span><b className="mono">v{v.policyVersion}</b><small>goes up on every key change</small></div>
        </div>
        <div className="key-display">
          <div><span>PRIMARY KEY · ML-DSA-65 · keccak256(pk)</span><b className="mono">{sh(v.pkHash!, 10, 8)}</b><small>data <a href={`${DEPLOY.explorer}/address/${v.dataA}`}>{sh(v.dataA!, 4, 4)}</a> · <a href={`${DEPLOY.explorer}/address/${v.dataB}`}>{sh(v.dataB!, 4, 4)}</a></small></div>
          <div><span>RECOVERY KEY · SLH-DSA-SHA2-128s</span><b className="mono">{sh(v.recoveryKey!, 10, 8)}</b><small>can replace the primary key</small></div>
        </div>
        <h3 className="vx-h">History · {v.events!.length} event{v.events!.length === 1 ? "" : "s"}</h3>
        <ol className="vx-log">{v.events!.map((e, i) => <li key={i}>
          <div><b>{EV[e.kind] ?? e.kind}</b>{e.kind === "PrimaryKeyChanged" && e.detail.byRecovery === true ? <em> · by SLH-DSA recovery key</em> : null}</div>
          <span className="mono">{Object.entries(e.detail).filter(([k]) => k !== "byRecovery").map(([k, val]) => `${k} ${typeof val === "string" && val.startsWith("0x") ? sh(val, 6, 4) : String(val)}`).join(" · ")}</span>
          <a className="mono" href={`${DEPLOY.explorer}/tx/${e.tx}`} target="_blank" rel="noreferrer">block {e.block.toLocaleString("en-US")} · {sh(e.tx, 6, 4)} <ExternalLink size={11}/></a>
        </li>)}</ol>
        <p className="fine">Read at {v.readAt.replace("T", " ").slice(0, 19)} UTC from {DEPLOY.rpc}. JSON: <a href={`/api/vault/${v.address}`}>/api/vault/{sh(v.address)}</a></p>
      </section>}
    </div></main>
  </div>;
}
