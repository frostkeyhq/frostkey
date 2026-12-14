"use client";

// Landing, "glacier" edition: the Hashfort page structure (sky hero → paper sections with ruled grids) in an ice world.
// ML-DSA is lattice cryptography; ice is a crystal lattice. Every claim here is something lib/engine actually does.
import { useEffect, useState } from "react";
import { Braces, Check, Copy, Fingerprint, Maximize2, X as XIcon, KeyRound, Layers, Minus, ScanLine, ShieldCheck, Terminal } from "lucide-react";
import { BRAND } from "@/lib/brand";
import { DEPLOY } from "@/lib/chain";
import { BrandMark } from "@/components/brand-mark";
import { DecoderPanel, ScannerForm, type Tx } from "@/components/engine/panels";
import { NavSocials, useToken } from "@/components/token-bar";

const Mk = ({ x, y }: { x: string; y: string }) => <i className="mk" style={{ left: x, top: y }} aria-hidden="true"/>;
const corners = (cols: number) => Array.from({ length: cols + 1 }, (_, i) => `${(i / cols) * 100}%`).flatMap((x) => [<Mk key={`t${x}`} x={x} y="0"/>, <Mk key={`b${x}`} x={x} y="100%"/>]);
const short = (a: string) => a.slice(0, 6) + "…" + a.slice(-4);

function CaPill() {
  const t = useToken(); const [ok, setOk] = useState(false);
  if (!t.ca) return <span className="capill"><span className="k">CA</span><span className="v"><i/>Coming soon</span></span>;
  return <button className="capill live" onClick={async () => { try { await navigator.clipboard.writeText(t.ca!); setOk(true); setTimeout(() => setOk(false), 1500); } catch {} }} title={`Copy the $${t.symbol} contract address`}>
    <span className="k">CA</span><span className="v"><i/>{short(t.ca)}</span>{ok ? <Check size={13}/> : <Copy size={13}/>}</button>;
}

function Nav() {
  return <nav className="nav wrap">
    <a className="brand" href="/"><span className="logotile"><BrandMark size={30}/></span>{BRAND.name}</a>
    <div className="tabs"><a className="on" href="#top">Overview</a><a href="#standards">Standards</a><a href="#how">How it works</a><a href="#scan">Scanner</a><a href="#decode">Decoder</a><a href="#roadmap">Roadmap</a><a href="#pricing">Pricing</a><a href="#token">Token</a></div>
    <div className="navr"><CaPill/><NavSocials/><a className="b solid" href="/app">Open the app</a></div>
  </nav>;
}

const NODES: [string, typeof KeyRound, number, number][] = [
  ["24 words", KeyRound, 0, 3], ["25th word", Layers, 0, 98], ["Scanner", ScanLine, 0, 194],
  ["ML-DSA-65", Fingerprint, 538, 3], ["SLH-DSA", ShieldCheck, 538, 98], ["Decoder", Braces, 538, 194],
];
function Flow({ small = false }: { small?: boolean }) {
  return <div className={small ? "flow sm" : "flow"} aria-hidden="true"><div className="flowshade"/>
    <svg className="lines" viewBox="0 0 670 215" preserveAspectRatio="none">
      <g className="base"><path d="M132 16 H196 V80 H261"/><path d="M132 111 H261"/><path d="M132 207 H196 V140 H261"/><path d="M399 80 H464 V16 H538"/><path d="M399 111 H538"/><path d="M399 140 H464 V207 H538"/></g>
      <g className="run"><path d="M132 16 H196 V80 H261"/><path d="M399 140 H464 V207 H538"/></g>
    </svg>
    {NODES.map(([t, I, x, y]) => <span key={t} className="nd" style={{ left: x, top: y }}><I/>{t}</span>)}
    <div className="hub"><i className="h1"/><i className="h2"/><i className="h3"/><i className="h4"/><div className="paper"><BrandMark size={58}/></div></div>
  </div>;
}

function Hero() {
  return <header className="hero" id="top">
    <div className="ice" aria-hidden="true"/>
    <div className="frost" aria-hidden="true"/>
    <Nav/>
    <div className="herotext wrap">
      <span className="tag light"><i/>NIST post-quantum · Robinhood Chain</span>
      <h1>Freeze your keys{" "}<br/>before Q-Day.</h1>
      <p className="lede">When quantum computers can turn a public key back into a private key, every exposed wallet is open.{" "}<br/>{BRAND.name} derives NIST post-quantum keys from your 24 words, checks every transaction before you sign,{" "}<br/>and tells you which of your addresses are already exposed.</p>
      <div className="ctas"><a className="b solid lg" href="/app">Generate your keys</a><a className="b ghost lg" href="#scan">Scan your address</a></div>
      <p className="status"><b>Live on Robinhood Chain</b> vault contract, ML-DSA-65 verified on chain<span>·</span><a href={`${DEPLOY.explorer}/address/${DEPLOY.factory}`}>factory {DEPLOY.factory?.slice(0, 6)}…{DEPLOY.factory?.slice(-4)}</a><span>·</span><a href="/api/vault">on-chain proof</a><span>·</span><a href="/api/selftest">signature test</a><span>·</span><a href="/vault">vault explorer</a></p>
      <Flow/>
    </div>
    <ul className="chains"><li className="lbl">Scans</li><li>Robinhood Chain</li><li className="sep"/><li>Ethereum</li><li className="sep"/><li>Base</li><li className="sep"/><li>Arbitrum</li><li className="sep"/><li>Bitcoin</li></ul>
  </header>;
}

function Standards() {
  return <section className="sec wrap" id="standards">
    <div className="split"><div><span className="tag"><i/>v2 · live engine</span><h2 className="l">Two NIST standards.<br/>One phrase.</h2></div>
      <p className="sub r">Your 24 words derive an ML-DSA-65 signing key (FIPS 204) and a hash-only SLH-DSA recovery key (FIPS 205). Both are built in your browser and never leave it.</p></div>
    <div className="bigimg"><img src="/images/ice-standards.jpg" alt="A lattice cube of ice crystals beside a key frozen in a block of ice"/></div>
    <div className="grid g3 facts">{corners(3)}
      <div className="cell"><span className="k">Signing key · FIPS 204</span><h3>ML-DSA-65</h3><p>Lattice-based. Signs every transaction intent with a 3,309-byte signature and verifies it on the spot. Public key: 1,952 bytes.</p></div>
      <div className="cell"><span className="k">Recovery key · FIPS 205</span><h3>SLH-DSA-SHA2-128s</h3><p>Built from hashes alone, kept apart from the signing key. In v2 it can move your vault to a new phrase from the app, checked on chain. Public key: 32 bytes.</p></div>
      <div className="cell"><span className="k">Verify it yourself</span><h3>In the browser and the CLI</h3><p>Export any signed intent as JSON and check it offline with <code>npx {BRAND.slug}-cli verify</code>. Exit code 1 if anything is off.</p></div>
    </div>
    <div className="ctarow"><a className="b dark lg" href="/app">Open the app</a><a className="b line lg" href={BRAND.npm}>Verify it yourself</a>{BRAND.github ? <a className="b line lg" href={BRAND.github}>Read the code</a> : null}</div>
  </section>;
}

const FEATS: [string, string, string, string][] = [
  ["ice-c1", "ML-DSA-65 signing key", "The lattice key that signs every intent you approve, bound to chain, vault, nonce, target, value and calldata.", "A cube of ice crystals in a perfect lattice"],
  ["ice-c2", "A 25th word for a decoy", "The same 24 words plus any extra word open a completely different vault. Keep a small balance behind a duress word.", "Two keys frozen side by side in one block of ice"],
  ["ice-c3", "SLH-DSA recovery key", "Hash-based and stored apart. If lattices ever weaken, it signs the rotation to a fresh key.", "A shard of ice with a key frozen at its core"],
  ["ice-c4", "Read before you sign", "The decoder turns raw calldata into plain words and flags unlimited approvals, NFT drainers and foreign recipients. Offline.", "A magnifying lens made of ice"],
];
function Features() {
  return <section className="sec wrap center" id="features">
    <span className="tag"><i/>Built for Q-Day</span>
    <h2>Everything your keys need, in one engine.</h2>
    <p className="sub">No account, no server holding your keys, nothing to install. Key derivation, signing and decoding run in your browser tab; only the scanner reads public chain data.</p>
    <div className="grid g4 feats">{corners(4)}{FEATS.map(([img, h, p, alt]) => <div key={h} className="cell"><div className="fimg"><img src={`/images/${img}.jpg`} alt={alt} loading="lazy"/></div><h3>{h}</h3><p>{p}</p></div>)}</div>
  </section>;
}

const STEPS: [string, string, string, string][] = [
  ["scan", "Scan what's exposed", "Paste an address. Any address that has signed a transaction has published its public key; the scanner checks five chains and says which.", "Recording: an address scanned across Robinhood Chain, Ethereum, Base and Arbitrum, verdict exposed"],
  ["vault", "Derive your vault and sign", "Generate 24 words, derive the ML-DSA-65 and SLH-DSA keys, then sign a transaction intent and verify the 3,309-byte signature.", "Recording: a phrase generated, keys derived and an intent signed with ML-DSA-65"],
  ["decode", "Read before you sign", "Paste the calldata a site asks you to sign. The decoder spells out what it does and flags unlimited approvals.", "Recording: an unlimited approval decoded and flagged"],
];
function Loop({ name, label }: { name: string; label: string }) {
  return <video className="loop" autoPlay muted loop playsInline preload="metadata" poster={`/tutorial/${name}.jpg`} aria-label={label}>
    <source src={`/tutorial/${name}.webm`} type="video/webm"/><source src={`/tutorial/${name}.mp4`} type="video/mp4"/></video>;
}
function Viewer({ name, label, title, onClose }: { name: string; label: string; title: string; onClose: () => void }) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.fullscreenElement) onClose(); };
    document.addEventListener("keydown", k); const o = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = o; };
  }, [onClose]);
  return <div className="viewer" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
    <div className="viewer-in" ref={setBox} onClick={(e) => e.stopPropagation()}>
      <div className="viewer-bar"><b>{title}</b><span>
        <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : box?.requestFullscreen?.())} aria-label="Toggle fullscreen"><Maximize2 size={15}/> Fullscreen</button>
        <button onClick={onClose} aria-label="Close"><XIcon size={16}/></button></span></div>
      <video autoPlay muted loop playsInline controls poster={`/tutorial/${name}.jpg`} aria-label={label}>
        <source src={`/tutorial/${name}.webm`} type="video/webm"/><source src={`/tutorial/${name}.mp4`} type="video/mp4"/></video>
    </div>
  </div>;
}
const V2STEPS: [string, string, string, string][] = [
  ["v2-rotate", "Move the vault to a new phrase", "Same address, same funds, new keys. Signed by your ML-DSA-65 key, or by the SLH-DSA recovery key if the signing key is in doubt. Afterwards the old phrase controls nothing.", "Recording: a vault moved to a new phrase in four on-chain steps, the phrase hidden"],
  ["v2-tokens", "Send $FROST, dry run first", "Any ERC-20 leaves the vault with an ML-DSA-65 signature. The deployed verifier checks it with a free eth_call before your wallet is asked for gas.", "Recording: 25,000 FROST sent from the vault after the on-chain dry run passed"],
  ["v2-explorer", "Read any vault", "Balance, keys, nonce and the full history of any Frostkey vault, read live from Robinhood Chain. Plus a batch scan for ten addresses at once.", "Recording: the vault explorer showing a vault's keys and its rotation history"],
];
function V2Demo() {
  const [open, setOpen] = useState<number | null>(null);
  return <section className="sec wrap" id="v2">
    <div className="split"><div><span className="tag"><i/>New · Frostkey v2</span><h2 className="l">Your vault,<br/>now with an exit plan.</h2></div>
      <p className="sub r">Same contracts on Robinhood Chain, nothing redeployed. Recorded from the app on a local fork of Robinhood Chain with a test wallet; the new phrase is hidden.</p></div>
    <div className="grid g3 steps">{corners(3)}
      {V2STEPS.map(([v, h, p, label], i) => <div key={v} className="step"><button className="shot vid" onClick={() => setOpen(i)} aria-label={`Play the ${h.toLowerCase()} demo larger`}><Loop name={v} label={label}/><span className="enlarge"><Maximize2 size={14}/> Watch larger</span></button>
        <p className="num">0{i + 1}</p><h3>{h}</h3><p>{p}</p></div>)}
    </div>
    <div className="ctarow"><a className="b dark lg" href="/app">Open the app</a><a className="b line lg" href="/vault">Vault explorer</a><a className="b line lg" href="/app#batch">Batch scan</a></div>
    {open !== null && <Viewer name={V2STEPS[open][0]} label={V2STEPS[open][3]} title={`v2 · 0${open + 1} · ${V2STEPS[open][1]}`} onClose={() => setOpen(null)}/>}
  </section>;
}

function How() {
  const [open, setOpen] = useState<number | null>(null);
  return <section className="sec wrap" id="how">
    <div className="split"><div><span className="tag"><i/>How it works · real recordings</span><h2 className="l">From exposed to ready<br/>in three steps.</h2></div>
      <p className="sub r">Recorded from the live app as it is today. The scan is live, the keys are real and the signature verifies. The phrase in the recording is a throwaway.</p></div>
    <div className="grid g3 steps">{corners(3)}
      {STEPS.map(([v, h, p, label], i) => <div key={v} className="step"><button className="shot vid" onClick={() => setOpen(i)} aria-label={`Play the ${h.toLowerCase()} demo larger`}><Loop name={v} label={label}/><span className="enlarge"><Maximize2 size={14}/> Watch larger</span></button>
        <p className="num">0{i + 1}</p><h3>{h}</h3><p>{p}</p></div>)}
    </div>
    {open !== null && <Viewer name={STEPS[open][0]} label={STEPS[open][3]} title={`0${open + 1} · ${STEPS[open][1]}`} onClose={() => setOpen(null)}/>}
  </section>;
}

function Scan() {
  return <section className="wrap" id="scan">
    <div className="scanbox">{corners(1)}
      <div><h3>Is your key already public?</h3><p>Paste any EVM or Bitcoin address. {BRAND.name} reads Robinhood Chain, Ethereum, Base, Arbitrum and Bitcoin and tells you whether its public key is already on-chain. Nothing is stored.</p></div>
      <div className="scanform"><ScannerForm/></div>
    </div>
  </section>;
}

function Decode() {
  const [tx, setTx] = useState<Tx>({ to: "", value: "0", data: "" });
  return <section className="sec wrap" id="decode">
    <div className="split"><div><span className="tag"><i/>Calldata decoder · offline</span><h2 className="l">Read it<br/>before you sign it.</h2></div>
      <p className="sub r">Pick a sample or paste the raw transaction a site wants you to sign. Decoding happens in this tab with no network call: ERC-20, Permit and Permit2, NFT approvals, Uniswap V2/V3, the Universal Router and multicall.</p></div>
    <div className="decwrap">{corners(1)}<DecoderPanel tx={tx} setTx={setTx}/></div>
  </section>;
}

const WHERE: [string, string, boolean[]][] = [
  ["Key derivation", "24 words → ML-DSA-65 + SLH-DSA", [true, true, false, false]],
  ["Signing", "ML-DSA-65 intent signatures", [true, false, false, false]],
  ["Verification", "re-check any exported signature", [true, true, false, false]],
  ["Calldata decoder", "drainers, unlimited approvals", [true, true, false, false]],
  ["Exposure scanner", "public chain data only", [true, true, true, true]],
];
function Where() {
  return <section className="sec wrap" id="where">
    <div className="perm"><div className="permh"><h3>What runs where</h3><p>Only the scanner touches the network, and only to read public chain data. Your words and keys stay in the tab, held in memory and wiped when you leave.</p></div>
      <div className="permt"><table><thead><tr><th/><th>Your browser</th><th>The CLI</th><th>{BRAND.name} server</th><th>Public RPCs</th></tr></thead>
        <tbody>{WHERE.map(([h, s, v], i) => <tr key={h} className={i === 0 ? "hl" : ""}><th><b>{h}</b><span>{s}</span></th>{v.map((y, j) => <td key={j} className={y ? "y" : "n"}>{y ? <Check size={16}/> : <Minus size={14}/>}</td>)}</tr>)}</tbody></table></div></div>
  </section>;
}

function Measured() {
  return <section className="sec wrap" id="measured">
    <div className="split"><div><span className="tag"><i/>Measured</span><h2 className="l">Numbers from the test suite,<br/>not a pitch.</h2></div>
      <p className="sub r">Every figure comes from running the engine: the browser signer, the CLI&apos;s tests and a live scan.</p></div>
    <div className="grid g4 stats">{corners(4)}
      <div className="cell"><p className="big">3,309 B</p><h3>ML-DSA-65 signature</h3><p>Every intent, signed and verified in the browser.</p></div>
      <div className="cell"><p className="big">1,952 B</p><h3>Signing public key</h3><p>FIPS 204, security category 3.</p></div>
      <div className="cell"><p className="big">5</p><h3>Chains per scan</h3><p>Robinhood Chain, Ethereum, Base, Arbitrum and Bitcoin, in parallel.</p></div>
      <div className="cell"><p className="big">111 / 111</p><h3>Review checks passing</h3><p>Engine, vault contract, the vault UI on a Robinhood Chain fork and every button on this site. <a href="https://github.com/frostkeyhq/frostkey/blob/main/AUDIT.md">Rerun them yourself</a>.</p></div>
    </div>
  </section>;
}

const TERM = [
  ["$ ", `npx ${BRAND.slug}-cli scan 0xd8dA…6045`, "cmd"],
  ["", "verdict  EXPOSED", "warn"],
  ["", "  Robinhood Chain  exposed  nonce 14", ""],
  ["", "  Ethereum         exposed  nonce 5979 · 7702", ""],
  ["", "  Base             exposed  nonce 70 · 7702", ""],
  ["$ ", `npx ${BRAND.slug}-cli verify signed.json`, "cmd"],
  ["", "digest recomputed from the tx fields  matches", "ok"],
  ["", "ML-DSA-65 signature (3309 B)    valid", "ok"],
];
function Cli() {
  return <section className="sec wrap" id="cli">
    <div className="x4"><div className="permh"><span className="tag"><i/>CLI</span><h3>The same engine, in your terminal.</h3>
      <p>Scan, decode, verify, keygen and derive, with <code>--json</code> for scripts, cron jobs and CI. Decode exits with code 2 on a dangerous transaction.</p>
      <a className="b dark" href={BRAND.npm}><Terminal size={14}/>&nbsp; {BRAND.slug}-cli on npm</a></div>
      <pre className="term" aria-label="Example CLI output">{TERM.map(([p, t, c], i) => <div key={i} className={c}><span className="p">{p}</span>{t}</div>)}</pre></div>
  </section>;
}

function Pricing() {
  const T = BRAND.ticker;
  return <section className="sec wrap" id="pricing">
    <div className="split"><div><span className="tag"><i/>Pricing</span><h2 className="l">Free to use.<br/>More for holders.</h2></div>
      <p className="sub r">Everything that runs today is free. Holding ${T} in your own wallet will unlock hosted extras as later phases ship. No payment, no staking, no lock; sell below the threshold and the plan steps down.</p></div>
    <div className="grid g3 pricing">{corners(3)}
      <div className="cell"><h3>Community</h3><p className="pr">0 <small>${T} needed</small></p><ul><li>Offline post-quantum keys and decoder</li><li>Your own vault on Robinhood Chain (you pay the gas)</li><li>Exposure scanner, five chains</li><li>{BRAND.slug}-cli on npm</li><li>MCP with your own model key (Phase 03)</li></ul><a className="b line pick" href="/app">Start free</a></div>
      <div className="cell hl"><h3>Pro</h3><p className="pr">500K <small>${T} held</small></p><ul><li>Hosted AI key with a daily quota (Phase 03)</li><li>10 sponsored vault transactions a day, once the relayer ships (not built yet)</li><li>Priority on the hosted MCP server (Phase 03)</li></ul><span className="b dark pick lock">Ships with Phase 03</span></div>
      <div className="cell"><h3>Sovereign</h3><p className="pr">2M <small>${T} held</small></p><ul><li>Everything in Pro, without limits</li><li>24/7 cloud Guardian agent (Phase 02)</li><li>Unlimited sponsored vault transactions (relayer not built yet)</li><li>Early access to new phases</li></ul><span className="b line pick lock">Ships with Phase 02</span></div>
    </div>
    <p className="fine below">Proposed model. Only Community features run today; the rest ship with the phases named. Thresholds can change before release. Holding ${T} gives access to software features only; it is not an investment and carries no claim on anything.</p>
  </section>;
}

const PHASES: [string, string, string, string, string[], string][] = [
  ["ice-p1", "Phase 01 · live · v2", "Core", "Post-quantum keys from your 24 words, a vault contract on Robinhood Chain that only moves funds with an ML-DSA-65 signature, the offline decoder, the exposure scanner and the CLI.", ["Vault contract live on Robinhood Chain, ML-DSA-65 checked on chain", "v2: move a vault to a new phrase, signed by ML-DSA-65 or the SLH-DSA recovery key", "v2: ETH and any ERC-20 from the vault, each dry-run on chain first", "v2: vault explorer and batch exposure scan", `${BRAND.slug}-cli 0.2 on npm: vault and selftest`], "A round vault door carved into a glacier wall"],
  ["ice-p2", "Phase 02 · not built yet", "Guardian", "A scoped agent that watches your vault and acts only inside limits the vault contract enforces.", ["Scoped agent key with a daily cap, revocable by the main key", "Pre-signed escape transfer it can only broadcast", "x402 micro-payments from the capped key"], "A lone ice watchtower with a light at its top"],
  ["ice-p3", "Phase 03 · not built yet", "MCP", `${BRAND.name} tools inside Claude Code, Cursor and other MCP clients, with your own model key or a hosted one for holders.`, ["Community: your own model key, free", `Pro: hosted key with a daily quota`, "Sovereign: unlimited, plus the cloud Guardian"], "Layers of blue and white ice stacked in a glacier wall"],
];
function Roadmap() {
  return <section className="sec wrap" id="roadmap">
    <div className="split"><div><span className="tag"><i/>Roadmap</span><h2 className="l">Built in layers.<br/>Custody first.</h2></div>
      <p className="sub r">Agents and MCP are extensions, never the foundation. They never receive the master signing keys, and nothing in Phase 02 runs until the vault contract is independently reviewed.</p></div>
    <div className="grid g3 phases">{corners(3)}{PHASES.map(([img, k, h, p, items, alt]) => <div key={h} className="cell"><div className="fimg"><img src={`/images/${img}.jpg`} alt={alt} loading="lazy"/></div>
      <span className={k.includes("live") ? "k live" : "k"}>{k}</span><h3>{h}</h3><p>{p}</p><ul>{items.map((t) => <li key={t}>{t}</li>)}</ul></div>)}</div>
    <p className="fine below">No {BRAND.name} MCP package is published. Do not install any package that claims to be one until it is announced on this site.</p>
  </section>;
}

function Token() {
  const t = useToken() as ReturnType<typeof useToken> & { burn?: { dead: string; pct: number; deadUrl: string } | null };
  const [ok, setOk] = useState(false);
  const [burn, setBurn] = useState<{ dead: string; pct: number; deadUrl: string } | null>(null);
  useEffect(() => { fetch("/api/token").then((r) => r.json()).then((j) => setBurn(j.burn ?? null)).catch(() => {}); }, [t.ca]);
  return <section className={t.ca ? "sec wrap" : "sec wrap soon"} id="token">
    <div className="tok"><div className="tokl"><span className="tag"><i/>${t.symbol} on Robinhood Chain</span><h2 className="l">Contract address<br/>and chart</h2>
      <p className="sub l">The token lives on Robinhood Chain (chain id 4663). Check the address below against the explorer before you interact with any contract that claims to be ours.</p>
      <div className="cabox">{corners(1)}<span className="kicker">${t.symbol} contract · Robinhood Chain</span>
        <div className="carow"><span className={t.ca ? "ca mono" : "ca pending"}>{t.ca ?? "Coming soon"}</span>
          <button className="copy" disabled={!t.ca} onClick={async () => { if (!t.ca) return; try { await navigator.clipboard.writeText(t.ca); setOk(true); setTimeout(() => setOk(false), 1500); } catch {} }}>{ok ? "Copied" : "Copy"}</button></div></div>
      {burn && <div className="burnbox"><span className="kicker">Burned forever</span><p className="burnbig">{Number(burn.dead).toLocaleString("en-US", { maximumFractionDigits: 0 })} ${t.symbol}</p><p className="fine">{burn.pct}% of the supply sits at the dead address. <a href={burn.deadUrl}>Check it on the explorer</a></p></div>}
      <ul className="tlinks">{t.buy && <li><a href={t.buy}>Buy ${t.symbol}</a></li>}{t.chart && <li><a href={t.chart}>${t.symbol} chart</a></li>}{t.ca && <li><a href={`${t.explorer}/token/${t.ca}`}>${t.symbol} on the explorer</a></li>}<li><a href="#scan">Scan any address for exposed keys</a></li><li><a href={BRAND.npm}>{BRAND.slug}-cli on npm</a></li></ul></div>
      <div className="chart">{t.chart ? <iframe src={t.chart} title={`$${t.symbol} chart`}/> : <div className="chart-empty"><BrandMark size={72}/><p>{t.ca ? "The chart link appears here once it is set." : `$${t.symbol} is not live yet. The contract address appears here the moment it is.`}</p></div>}</div></div>
  </section>;
}

function Foot() {
  return <footer className="foot"><div className="ice" aria-hidden="true"/>
    <div className="wrap footin"><div><span className="tag light"><i/>Start today</span><h2>Freeze what you<br/>can&apos;t afford to lose.</h2></div>
      <div className="ctas"><a className="b solid lg" href="/app">Generate your keys</a><a className="b ghost lg" href="#scan">Scan your address</a></div></div>
    <div className="wrap legal"><a className="brand" href="/"><span className="logotile"><BrandMark size={24}/></span>{BRAND.name}</a>
      <span className="footsoc"><NavSocials/></span>
      <span>Robinhood Chain · post-quantum keys · Phase 01 engine, <a href="https://github.com/frostkeyhq/frostkey/blob/main/AUDIT.md">internal review with reproducible checks</a>, not a third-party audit. Vault contract live, not independently audited. Not financial advice.</span></div>
  </footer>;
}

export default function Glacier() {
  return <div className="gl"><Hero/><main className="cream"><Standards/><V2Demo/><Features/><How/><Scan/><Decode/><Where/><Measured/><Cli/><Roadmap/><Pricing/><Token/></main><Foot/></div>;
}

