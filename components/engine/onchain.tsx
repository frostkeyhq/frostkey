"use client";
// The vault on Robinhood Chain: create it from the keys in this tab, fund it, and move funds with an ML-DSA-65
// signature. Any EVM wallet only pays gas and submits; it cannot move anything without the post-quantum signature.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Copy, ExternalLink, Loader2, RefreshCw, Send, ShieldAlert, Wallet } from "lucide-react";
import { createPublicClient, createWalletClient, custom, formatEther, http, isAddress, parseEther, toHex, type Address, type EIP1193Provider, type Hex } from "viem";
import { DEPLOY, FACTORY_ABI, VAULT_ABI } from "@/lib/chain";
import { precompute } from "@/lib/chain/mldsa-data";
import { short, signIntent, type PQVault } from "@/lib/engine/keys";
import type { Tx } from "@/components/engine/panels";

const ZERO_SALT = ("0x" + "00".repeat(32)) as Hex;
const CHAIN = {
  id: DEPLOY.chainId, name: DEPLOY.chainName, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [DEPLOY.rpc] } }, blockExplorers: { default: { name: "Blockscout", url: DEPLOY.explorer } },
} as const;
const eth = () => (typeof window !== "undefined" ? (window as unknown as { ethereum?: EIP1193Provider }).ethereum : undefined);

type State = { address: Address; exists: boolean; balance: bigint; nonce: bigint; policyVersion: bigint };
export type VaultLive = { address: string; nonce: bigint; policyVersion: bigint };

// Wallets reject with plain objects ({ code, message }), viem with errors carrying shortMessage: turn all of them into one clear line.
function errText(e: unknown, fallback: string): string {
  const o = (e ?? {}) as { code?: number; shortMessage?: string; message?: string; cause?: unknown; details?: string };
  const code = o.code ?? (o.cause as { code?: number } | undefined)?.code;
  if (code === 4001 || /user (rejected|denied|cancel)/i.test(String(o.message ?? o.shortMessage ?? o.details ?? ""))) return "Request rejected in your wallet. Nothing was sent.";
  if (code === -32002) return "Your wallet already has a request open. Open the wallet extension and finish or close it, then try again.";
  if (/insufficient funds/i.test(String(o.message ?? o.details ?? ""))) return "Your wallet does not have enough ETH on Robinhood Chain to pay gas.";
  const m = o.shortMessage ?? o.message ?? (typeof e === "string" ? e : "");
  return m ? String(m).split("\n")[0] : fallback;
}

export function OnchainVault({ vault, tx, onLive }: { vault: PQVault; tx: Tx; onLive: (v: VaultLive) => void }) {
  const [account, setAccount] = useState<Address | null>(null);
  const [st, setSt] = useState<State | null>(null);
  const [data, setData] = useState<{ A: Hex; B: Hex } | null>(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [done, setDone] = useState<{ label: string; hash: Hex }[]>([]);
  const [to, setTo] = useState("");
  const [amount, setAmount] = useState("");
  const [copied, setCopied] = useState(false);

  // reads go straight to the Robinhood Chain RPC, whatever network the wallet is on; writes go through the wallet
  const pub = useCallback(() => createPublicClient({ chain: CHAIN, transport: http(DEPLOY.rpc) }), []);
  const wallet = useCallback(() => createWalletClient({ chain: CHAIN, transport: custom(eth()!) }), []);

  const refresh = useCallback(async () => {
    if (!DEPLOY.factory) return;
    const c = pub();
    const d = data ?? (() => { const { A, B } = precompute(vault.mlPublicKey); return { A: toHex(A), B: toHex(B) }; })();
    if (!data) setData(d);
    const f = { address: DEPLOY.factory, abi: FACTORY_ABI } as const;
    const [dA, dB] = await Promise.all([c.readContract({ ...f, functionName: "dataAddress", args: [d.A] }), c.readContract({ ...f, functionName: "dataAddress", args: [d.B] })]);
    const address = await c.readContract({ ...f, functionName: "predict", args: [dA, dB, vault.mlCommitment, toHex(vault.slhPublicKey), ZERO_SALT] });
    const [code, balance] = await Promise.all([c.getCode({ address }), c.getBalance({ address })]);
    const exists = !!code && code !== "0x";
    const v = { address, abi: VAULT_ABI } as const;
    const [nonce, policyVersion] = exists ? await Promise.all([c.readContract({ ...v, functionName: "nonce" }), c.readContract({ ...v, functionName: "policyVersion" })]) : [0n, 1n];
    setSt({ address, exists, balance, nonce, policyVersion });
    onLive({ address, nonce, policyVersion });
  }, [data, vault, pub, onLive]);

  async function ensureChain() {
    const p = eth(); if (!p) throw new Error("No browser wallet found.");
    const hexId = toHex(DEPLOY.chainId);
    if ((await p.request({ method: "eth_chainId" })) === hexId) return;
    try { await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexId }] }); }
    catch (e) {
      const c = (e as { code?: number }).code ?? ((e as { data?: { originalError?: { code?: number } } }).data?.originalError?.code);
      if (c === 4001) throw e;
      await p.request({ method: "wallet_addEthereumChain", params: [{ chainId: hexId, chainName: CHAIN.name, nativeCurrency: CHAIN.nativeCurrency, rpcUrls: [DEPLOY.rpc], blockExplorerUrls: [DEPLOY.explorer] }] });
    }
  }

  async function connect() {
    setErr("");
    const p = eth();
    if (!p) { setErr("No browser wallet found. Install MetaMask, Rabby or OKX Wallet; it only pays gas."); return; }
    try {
      setBusy("connect");
      const [a] = await p.request({ method: "eth_requestAccounts" }) as Address[];
      if (!a) throw new Error("The wallet returned no account. Unlock it and try again.");
      await ensureChain();
      setAccount(a);
      await refresh();
    } catch (e) { setErr(errText(e, "Could not connect to the wallet.")); }
    setBusy("");
  }
  useEffect(() => { setSt(null); setData(null); setDone([]); }, [vault]);

  // follow account switches and disconnects in the wallet
  useEffect(() => {
    const p = eth() as (EIP1193Provider & { on?: (e: string, f: (x: unknown) => void) => void; removeListener?: (e: string, f: (x: unknown) => void) => void }) | undefined;
    if (!p?.on) return;
    const f = (x: unknown) => { const list = x as Address[]; setAccount(list?.[0] ?? null); };
    p.on("accountsChanged", f);
    return () => p.removeListener?.("accountsChanged", f);
  }, []);

  // keep balance and nonce current, e.g. after a deposit from another wallet
  const refreshRef = useRef(refresh); refreshRef.current = refresh;
  useEffect(() => {
    if (!account) return;
    const id = setInterval(() => { if (!document.hidden) refreshRef.current().catch(() => {}); }, 12000);
    return () => clearInterval(id);
  }, [account]);
  const [reloading, setReloading] = useState(false);
  const reload = async () => { setReloading(true); setErr(""); try { await refresh(); } catch (e) { setErr(errText(e, "Could not read Robinhood Chain.")); } setReloading(false); };

  async function send(label: string, fn: () => Promise<Hex>) {
    setErr(""); setBusy(label);
    try {
      await ensureChain();
      const hash = await fn();
      const r = await pub().waitForTransactionReceipt({ hash });
      if (r.status !== "success") throw new Error(`Transaction reverted on chain: ${hash}`);
      await refresh().catch(() => {});
      setDone((d) => [{ label, hash }, ...d]);
    } catch (e) { setErr(errText(e, "Transaction failed.")); }
    setBusy("");
  }

  const create = () => send("Vault created", async () => {
    if (!account || !data || !DEPLOY.factory) throw new Error("Connect a wallet first.");
    return wallet().writeContract({ account, address: DEPLOY.factory, abi: FACTORY_ABI, functionName: "createWithKey", args: [data.A, data.B, vault.mlCommitment, toHex(vault.slhPublicKey), ZERO_SALT], gas: 7_500_000n, chain: CHAIN });
  });

  const execute = (label: string, target: string, value: bigint, calldata: Hex) => send(label, async () => {
    if (!account || !st?.exists) throw new Error("Create the vault first.");
    if (!isAddress(target)) throw new Error("Recipient is not a valid address.");
    // read the live nonce and policy version, sign here with ML-DSA-65, submit through the wallet
    const c = pub(); const v = { address: st.address, abi: VAULT_ABI } as const;
    const [nonce, policyVersion] = await Promise.all([c.readContract({ ...v, functionName: "nonce" }), c.readContract({ ...v, functionName: "policyVersion" })]);
    const s = signIntent(vault, { chainId: DEPLOY.chainId, vault: st.address, nonce, policyVersion, to: target as Hex, value, data: calldata });
    if (!s.verified) throw new Error("Local signature check failed.");
    return wallet().writeContract({ account, address: st.address, abi: VAULT_ABI, functionName: "execute", args: [target as Address, value, calldata, s.signature as Hex], gas: 6_500_000n, chain: CHAIN });
  });

  const sendEth = () => {
    let v: bigint; try { v = parseEther(amount || "0"); } catch { setErr("Amount is not a number."); return; }
    if (v <= 0n) { setErr("Enter an amount."); return; }
    if (!isAddress(to)) { setErr("Recipient is not a valid address."); return; }
    if (st && v > st.balance) { setErr(`The vault holds ${formatEther(st.balance)} ETH.`); return; }
    execute(`Sent ${amount} ETH`, to, v, "0x");
  };
  const sendDecoded = () => execute("Decoded transaction executed", tx.to, BigInt(tx.value || "0"), (tx.data || "0x") as Hex);

  const ex = (h: string, kind: "tx" | "address") => `${DEPLOY.explorer}/${kind}/${h}`;
  return <div className="onchain">
    <div className="eng-sub"><h3>Your vault on Robinhood Chain</h3><p>The vault contract moves funds only with an ML-DSA-65 signature from these keys. Your EVM wallet just pays gas; it holds no power over the vault.</p></div>
    {!account
      ? <button className="button button-dark full-button" onClick={connect} disabled={busy === "connect"}>{busy === "connect" ? <><Loader2 size={15} className="spin"/> Connecting…</> : <><Wallet size={15}/> Connect a wallet for gas</>}</button>
      : !st ? <div className="eng-meta"><Loader2 size={13} className="spin"/> Reading Robinhood Chain…</div>
      : <>
        <div className="key-display">
          <div><span>VAULT ADDRESS · {st.exists ? "DEPLOYED" : "NOT CREATED YET"}</span><b className="mono">{short(st.address, 10, 8)}</b>
            <small><button className="linkbtn" onClick={() => { navigator.clipboard.writeText(st.address); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? <><Check size={12}/> copied</> : <><Copy size={12}/> copy</>}</button> · <a href={ex(st.address, "address")} target="_blank" rel="noreferrer">explorer <ExternalLink size={11}/></a></small></div>
          <div><span>BALANCE · NONCE · POLICY</span><b className="mono">{formatEther(st.balance)} ETH</b><small>nonce {st.nonce.toString()} · policy v{st.policyVersion.toString()} · <button className="linkbtn" onClick={reload} disabled={reloading} aria-label="Refresh vault state"><RefreshCw size={11} className={reloading ? "spin" : ""}/> refresh</button></small></div>
        </div>
        <p className="receipt-note">The address is fixed by your public keys, so you can fund it before it exists. Gas paid by {short(account)}.</p>
        {!st.exists
          ? <button className="button button-dark full-button" onClick={create} disabled={!!busy}>{busy === "Vault created" ? <><Loader2 size={15} className="spin"/> Creating vault…</> : <>Create vault (about 6.3M gas) <ArrowRight size={15}/></>}</button>
          : <>
            <label className="eng-label" htmlFor="sendto">Send ETH from the vault</label>
            <div className="eng-row"><input id="sendto" className="eng-input mono" placeholder="0x… recipient" value={to} onChange={(e) => setTo(e.target.value.trim())} spellCheck={false}/>
              <input className="eng-input mono amt" placeholder="0.001" value={amount} onChange={(e) => setAmount(e.target.value.trim().replace(",", "."))} inputMode="decimal" aria-label="Amount in ETH"/>
              <button className="button button-light button-small" onClick={() => setAmount(formatEther(st.balance))} disabled={st.balance === 0n}>Max</button></div>
            {st.balance === 0n && <p className="receipt-note">The vault is empty. Send ETH on Robinhood Chain to the address above; the balance updates on its own.</p>}
            <div className="eng-row"><button className="button button-dark" onClick={sendEth} disabled={!!busy}>{busy.startsWith("Sent") ? <Loader2 size={15} className="spin"/> : <Send size={14}/>} Sign with ML-DSA-65 and send</button>
              {isAddress(tx.to) && <button className="button button-light" onClick={sendDecoded} disabled={!!busy}>Execute the decoded transaction</button>}</div>
            <p className="receipt-note">Each send is checked on chain by the ML-DSA-65 verifier (about 5.3M gas). The signature covers chain, vault, nonce, policy version, recipient, amount and calldata, so it runs once, exactly as signed.</p>
          </>}
      </>}
    {done.map((d) => <div key={d.hash} className="receipt-result eng-block"><div><Check size={15}/> {d.label.toUpperCase()}</div><a className="mono" href={ex(d.hash, "tx")} target="_blank" rel="noreferrer">{short(d.hash, 10, 8)} <ExternalLink size={11}/></a></div>)}
    {err && <div className="eng-alert bad"><ShieldAlert size={15}/><span>{err}</span></div>}
  </div>;
}

