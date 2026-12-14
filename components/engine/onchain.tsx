"use client";
// The vault on Robinhood Chain: create it from the keys in this tab, fund it, and move funds with an ML-DSA-65
// signature. Any EVM wallet only pays gas and submits; it cannot move anything without the post-quantum signature.
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Coins, Copy, ExternalLink, FlaskConical, KeyRound, Loader2, RefreshCw, RotateCcw, Send, ShieldAlert, Wallet } from "lucide-react";
import { BaseError, ContractFunctionRevertedError, createPublicClient, createWalletClient, custom, encodeFunctionData, formatEther, formatUnits, getAddress, http, isAddress, parseEther, parseUnits, toHex, type Address, type EIP1193Provider, type Hex } from "viem";
import { DEPLOY, ERC20_ABI, FACTORY_ABI, VAULT_ABI } from "@/lib/chain";
import { precompute } from "@/lib/chain/mldsa-data";
import { deriveVault, isValidPhrase, keyCommitment, newPhrase, normalize, short, signIntent, signRotation, wipe, type PQVault } from "@/lib/engine/keys";
import { useToken } from "@/components/token-bar";
import type { Tx } from "@/components/engine/panels";

const ZERO_SALT = ("0x" + "00".repeat(32)) as Hex;
const CHAIN = {
  id: DEPLOY.chainId, name: DEPLOY.chainName, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: { default: { http: [DEPLOY.rpc] } }, blockExplorers: { default: { name: "Blockscout", url: DEPLOY.explorer } },
} as const;
const eth = () => (typeof window !== "undefined" ? (window as unknown as { ethereum?: EIP1193Provider }).ethereum : undefined);

// role: what the keys in this tab can do on this vault. primary = sign transactions; recovery = only the SLH-DSA key matches
type Role = "primary" | "recovery" | "none";
type State = { address: Address; exists: boolean; balance: bigint; nonce: bigint; policyVersion: bigint; pkHash: Hex | null; recoveryKey: Hex | null; role: Role };
type TokenState = { address: Address; symbol: string; decimals: number; balance: bigint };

// A revert seen in the dry run, in words. The vault's custom errors come back by name.
function revertText(e: unknown): string | null {
  const r = e instanceof BaseError ? e.walk((x) => x instanceof ContractFunctionRevertedError) : null;
  const name = r instanceof ContractFunctionRevertedError ? r.data?.errorName : undefined;
  if (name === "BadSignature") return "Dry run: the on-chain verifier rejected the signature (these keys do not control this vault, or the vault changed). Nothing was sent.";
  if (name === "CallFailed") return "Dry run: the signature is valid, but the call inside reverted (for example not enough balance). Nothing was sent.";
  if (name) return `Dry run: the vault reverted with ${name}. Nothing was sent.`;
  return null;
}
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
  const [manual, setManual] = useState<Address | null>(null);
  const [openAddr, setOpenAddr] = useState("");
  const [dry, setDry] = useState("");
  const tokenInfo = useToken();
  const [tokenAddr, setTokenAddr] = useState("");
  const [token, setToken] = useState<TokenState | null>(null);
  const [tTo, setTTo] = useState("");
  const [tAmount, setTAmount] = useState("");
  const [rotPhrase, setRotPhrase] = useState("");
  const [rotPass, setRotPass] = useState("");
  const [rotBy, setRotBy] = useState<"primary" | "recovery">("primary");
  const [rotStep, setRotStep] = useState("");
  const [rotDone, setRotDone] = useState<Address | null>(null);

  // reads go straight to the Robinhood Chain RPC, whatever network the wallet is on; writes go through the wallet
  const pub = useCallback(() => createPublicClient({ chain: CHAIN, transport: http(DEPLOY.rpc, { timeout: 60_000 }) }), []);
  const wallet = useCallback(() => createWalletClient({ chain: CHAIN, transport: custom(eth()!) }), []);

  const refresh = useCallback(async () => {
    if (!DEPLOY.factory) return;
    const c = pub();
    const d = data ?? (() => { const { A, B } = precompute(vault.mlPublicKey); return { A: toHex(A), B: toHex(B) }; })();
    if (!data) setData(d);
    const f = { address: DEPLOY.factory, abi: FACTORY_ABI } as const;
    const [dA, dB] = await Promise.all([c.readContract({ ...f, functionName: "dataAddress", args: [d.A] }), c.readContract({ ...f, functionName: "dataAddress", args: [d.B] })]);
    const address = manual ?? await c.readContract({ ...f, functionName: "predict", args: [dA, dB, vault.mlCommitment, toHex(vault.slhPublicKey), ZERO_SALT] });
    const [code, balance] = await Promise.all([c.getCode({ address }), c.getBalance({ address })]);
    const exists = !!code && code !== "0x";
    const v = { address, abi: VAULT_ABI } as const;
    const [nonce, policyVersion, pkHash, recoveryKey] = exists
      ? await Promise.all([c.readContract({ ...v, functionName: "nonce" }), c.readContract({ ...v, functionName: "policyVersion" }), c.readContract({ ...v, functionName: "pkHash" }), c.readContract({ ...v, functionName: "recoveryKey" })])
      : [0n, 1n, null, null];
    const role: Role = !exists ? (manual ? "none" : "primary")
      : pkHash?.toLowerCase() === vault.mlCommitment.toLowerCase() ? "primary"
      : recoveryKey?.toLowerCase() === toHex(vault.slhPublicKey).toLowerCase() ? "recovery" : "none";
    setSt({ address, exists, balance, nonce, policyVersion, pkHash: pkHash as Hex | null, recoveryKey: recoveryKey as Hex | null, role });
    onLive({ address, nonce, policyVersion });
  }, [data, vault, pub, onLive, manual]);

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
  useEffect(() => { setSt(null); setData(null); setDone([]); setManual(null); setRotDone(null); setToken(null); }, [vault]);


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
  useEffect(() => { if (account) refreshRef.current().catch((e) => setErr(errText(e, "Could not read Robinhood Chain."))); }, [manual, account]);
  useEffect(() => {
    if (!account) return;
    const id = setInterval(() => { if (!document.hidden) refreshRef.current().catch(() => {}); }, 12000);
    return () => clearInterval(id);
  }, [account]);
  const [reloading, setReloading] = useState(false);
  const reload = async () => { setReloading(true); setErr(""); try { await refresh(); } catch (e) { setErr(errText(e, "Could not read Robinhood Chain.")); } setReloading(false); };

  async function send(label: string, fn: () => Promise<Hex>) {
    setErr(""); setDry(""); setBusy(label);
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

  // Sign one intent with ML-DSA-65, dry-run it on chain (eth_call: the deployed verifier checks the signature and the
  // call runs, nothing is spent), then submit through the wallet. A failed dry run never reaches the wallet.
  async function signAndSubmit(signer: PQVault, vaultAddr: Address, target: Address, value: bigint, calldata: Hex) {
    if (!account) throw new Error("Connect a wallet first.");
    const c = pub(); const v = { address: vaultAddr, abi: VAULT_ABI } as const;
    const [nonce, policyVersion] = await Promise.all([c.readContract({ ...v, functionName: "nonce" }), c.readContract({ ...v, functionName: "policyVersion" })]);
    const s = signIntent(signer, { chainId: DEPLOY.chainId, vault: vaultAddr, nonce, policyVersion, to: target, value, data: calldata });
    if (!s.verified) throw new Error("Local signature check failed.");
    const args = [target, value, calldata, s.signature as Hex] as const;
    try { await c.simulateContract({ account, ...v, functionName: "execute", args, gas: 6_500_000n }); }
    catch (e) { throw new Error(revertText(e) ?? `Dry run failed: ${errText(e, "the RPC did not answer")}. Nothing was sent.`); }
    setDry(`Dry run passed: the verifier on chain accepted the ML-DSA-65 signature for nonce ${nonce}. Confirm the gas in your wallet.`);
    return wallet().writeContract({ account, ...v, functionName: "execute", args, gas: 6_500_000n, chain: CHAIN });
  }

  const execute = (label: string, target: string, value: bigint, calldata: Hex) => send(label, async () => {
    if (!account || !st?.exists) throw new Error("Create the vault first.");
    if (st.role !== "primary") throw new Error("The keys in this tab are not this vault's primary key.");
    if (!isAddress(target)) throw new Error("Recipient is not a valid address.");
    return signAndSubmit(vault, st.address, target as Address, value, calldata);
  });

  // ---- v2: open a vault by address (after a rotation, the address no longer follows from the keys)
  const openExisting = () => {
    setErr("");
    if (!isAddress(openAddr)) { setErr("That is not a vault address."); return; }
    setSt(null); setToken(null); setManual(getAddress(openAddr));
  };

  // ---- v2: ERC-20 from the vault ($FROST by default)
  const loadToken = async (addr: string) => {
    setErr(""); setToken(null);
    if (!st?.exists) return;
    if (!isAddress(addr)) { setErr("Token address is not valid."); return; }
    try {
      const c = pub(); const t = { address: addr as Address, abi: ERC20_ABI } as const;
      const [symbol, decimals, balance] = await Promise.all([c.readContract({ ...t, functionName: "symbol" }), c.readContract({ ...t, functionName: "decimals" }), c.readContract({ ...t, functionName: "balanceOf", args: [st.address] })]);
      setToken({ address: addr as Address, symbol, decimals, balance });
    } catch { setErr("Could not read that token on Robinhood Chain."); }
  };
  useEffect(() => { if (st?.exists && !token && !tokenAddr && tokenInfo.ca) { setTokenAddr(tokenInfo.ca); loadToken(tokenInfo.ca); } }, [st?.exists, tokenInfo.ca]); // eslint-disable-line react-hooks/exhaustive-deps
  const sendToken = () => {
    if (!token) { setErr("Load a token first."); return; }
    let amt: bigint; try { amt = parseUnits(tAmount || "0", token.decimals); } catch { setErr("Amount is not a number."); return; }
    if (amt <= 0n) { setErr("Enter an amount."); return; }
    if (!isAddress(tTo)) { setErr("Recipient is not a valid address."); return; }
    if (amt > token.balance) { setErr(`The vault holds ${formatUnits(token.balance, token.decimals)} ${token.symbol}.`); return; }
    execute(`Sent ${tAmount} ${token.symbol}`, token.address, 0n, encodeFunctionData({ abi: ERC20_ABI, functionName: "transfer", args: [tTo as Address, amt] }))
      .then(() => loadToken(token.address));
  };

  // ---- v2: move the vault to a new phrase without moving funds
  const rotValid = normalize(rotPhrase).split(" ").length === 24 && isValidPhrase(rotPhrase);
  async function rotate() {
    if (!account || !st?.exists || !data || !DEPLOY.factory) return;
    setErr(""); setDry(""); setRotDone(null);
    let next: PQVault | null = null;
    try {
      setBusy("rotate"); setRotStep("Deriving the new keys…");
      next = await deriveVault(rotPhrase, rotPass);
      if (next.mlCommitment.toLowerCase() === st.pkHash?.toLowerCase()) throw new Error("That phrase is already this vault's primary key.");
      await ensureChain();
      const c = pub(); const f = { address: DEPLOY.factory, abi: FACTORY_ABI } as const;
      const { A, B } = precompute(next.mlPublicKey); const nA = toHex(A), nB = toHex(B);
      const [dA, dB] = await Promise.all([c.readContract({ ...f, functionName: "dataAddress", args: [nA] }), c.readContract({ ...f, functionName: "dataAddress", args: [nB] })]);
      const wc = wallet(); const self = st.address;
      const mine = async (label: string, hash: Hex) => { const r = await c.waitForTransactionReceipt({ hash }); if (r.status !== "success") throw new Error(`Transaction reverted on chain: ${hash}`); setDone((d) => [{ label, hash }, ...d]); };
      // 1-2: store the new public-key data (skipped when it already exists; same data, same address)
      for (const [label, bytes, at] of [["New key data A stored", nA, dA], ["New key data B stored", nB, dB]] as const) {
        const code = await c.getCode({ address: at });
        if (code && code !== "0x") continue;
        setRotStep(`${label.replace(" stored", "")}: confirm in your wallet…`);
        await mine(label, await wc.writeContract({ account, ...f, functionName: "storeData", args: [bytes], gas: 7_500_000n, chain: CHAIN }));
      }
      // 3: point the vault at the new primary key
      if (rotBy === "primary") {
        setRotStep("Signing the key change with the current ML-DSA-65 key…");
        await mine("Primary key rotated (signed by the old ML-DSA-65 key)", await signAndSubmit(vault, self, self, 0n, encodeFunctionData({ abi: VAULT_ABI, functionName: "setPrimaryKey", args: [dA, dB, next.mlCommitment] })));
      } else {
        setRotStep("Signing the key change with the SLH-DSA recovery key (takes a second)…");
        const pv = await c.readContract({ address: self, abi: VAULT_ABI, functionName: "policyVersion" });
        const r = signRotation(vault, self, keyCommitment(next.mlCommitment, dA, dB), pv);
        if (!r.verified) throw new Error("Local SLH-DSA signature check failed.");
        const args = [dA, dB, next.mlCommitment, r.signature as Hex] as const;
        try { await c.simulateContract({ account, address: self, abi: VAULT_ABI, functionName: "rotateWithRecovery", args, gas: 2_500_000n }); }
        catch (e) { throw new Error(revertText(e) ?? `Dry run failed: ${errText(e, "the RPC did not answer")}. Nothing was sent.`); }
        setDry("Dry run passed: the SLH-DSA verifier on chain accepted the recovery signature.");
        await mine("Primary key replaced by the SLH-DSA recovery key", await wc.writeContract({ account, address: self, abi: VAULT_ABI, functionName: "rotateWithRecovery", args, gas: 2_500_000n, chain: CHAIN }));
      }
      // 4: the new key moves the recovery key to the new phrase too, so the old phrase holds no power at all
      setRotStep("Moving the recovery key to the new phrase (signed by the new key)…");
      await mine("Recovery key moved to the new phrase", await signAndSubmit(next, self, self, 0n, encodeFunctionData({ abi: VAULT_ABI, functionName: "setRecoveryKey", args: [toHex(next.slhPublicKey)] })));
      setRotDone(self); setRotPhrase(""); setRotPass(""); setManual(self);
      await refresh().catch(() => {});
    } catch (e) { setErr(errText(e, "Rotation stopped.")); }
    finally { wipe(next); setBusy(""); setRotStep(""); }
  }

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
        <p className="receipt-note">{manual ? "Opened by address." : "The address is fixed by your public keys, so you can fund it before it exists."} Gas paid by {short(account)}. {st.exists && <a href={`/vault/${st.address}`} target="_blank" rel="noreferrer">Vault explorer <ExternalLink size={11}/></a>}</p>
        {st.exists && st.role !== "primary" && !rotDone && <div className={st.role === "recovery" ? "eng-alert warn" : "eng-alert bad"}><ShieldAlert size={15}/><span>{st.role === "recovery" ? "These keys are this vault's recovery key, not its primary key. You can only move the vault to a new phrase (below)." : "The keys in this tab do not control this vault. Nothing can be signed for it."}</span></div>}
        {!st.exists && manual
          ? <div className="eng-alert bad"><ShieldAlert size={15}/><span>No vault at this address on Robinhood Chain.</span></div>
          : !st.exists
          ? <button className="button button-dark full-button" onClick={create} disabled={!!busy}>{busy === "Vault created" ? <><Loader2 size={15} className="spin"/> Creating vault…</> : <>Create vault (about 6.3M gas) <ArrowRight size={15}/></>}</button>
          : <>
            <label className="eng-label" htmlFor="sendto">Send ETH from the vault</label>
            <div className="eng-row"><input id="sendto" className="eng-input mono" placeholder="0x… recipient" value={to} onChange={(e) => setTo(e.target.value.trim())} spellCheck={false}/>
              <input className="eng-input mono amt" placeholder="0.001" value={amount} onChange={(e) => setAmount(e.target.value.trim().replace(",", "."))} inputMode="decimal" aria-label="Amount in ETH"/>
              <button className="button button-light button-small" onClick={() => setAmount(formatEther(st.balance))} disabled={st.balance === 0n}>Max</button></div>
            {st.balance === 0n && <p className="receipt-note">The vault is empty. Send ETH on Robinhood Chain to the address above; the balance updates on its own.</p>}
            <div className="eng-row"><button className="button button-dark" onClick={sendEth} disabled={!!busy}>{busy.startsWith("Sent") ? <Loader2 size={15} className="spin"/> : <Send size={14}/>} Sign with ML-DSA-65 and send</button>
              {isAddress(tx.to) && <button className="button button-light" onClick={sendDecoded} disabled={!!busy}>Execute the decoded transaction</button>}</div>
            <p className="receipt-note">Each send is dry-run on chain first (free), then checked by the ML-DSA-65 verifier (about 5.3M gas). The signature covers chain, vault, nonce, policy version, recipient, amount and calldata, so it runs once, exactly as signed.</p>

            <div className="eng-sub v2"><h3><Coins size={15}/> Send a token</h3><p>Any ERC-20 the vault holds, ${tokenInfo.symbol} filled in. Same ML-DSA-65 signature, same dry run.</p></div>
            <div className="eng-row"><input className="eng-input mono" placeholder="0x… token contract" value={tokenAddr} onChange={(e) => { setTokenAddr(e.target.value.trim()); setToken(null); }} spellCheck={false} aria-label="Token contract"/>
              <button className="button button-light button-small" onClick={() => loadToken(tokenAddr)}>Load</button></div>
            {token && <p className="receipt-note mono">{token.symbol} in the vault: {formatUnits(token.balance, token.decimals)}</p>}
            <div className="eng-row"><input className="eng-input mono" placeholder="0x… recipient" value={tTo} onChange={(e) => setTTo(e.target.value.trim())} spellCheck={false} aria-label="Token recipient"/>
              <input className="eng-input mono amt" placeholder="100" value={tAmount} onChange={(e) => setTAmount(e.target.value.trim().replace(",", "."))} inputMode="decimal" aria-label="Token amount"/>
              <button className="button button-light button-small" onClick={() => token && setTAmount(formatUnits(token.balance, token.decimals))} disabled={!token || token.balance === 0n}>Max</button></div>
            <button className="button button-dark" onClick={sendToken} disabled={!!busy || !token}>{busy.startsWith("Sent") && token && busy.endsWith(token.symbol) ? <Loader2 size={15} className="spin"/> : <Send size={14}/>} Sign and send {token?.symbol ?? "token"}</button>
          </>}
        {st.exists && st.role !== "none" && <>
          <div className="eng-sub v2"><h3><RotateCcw size={15}/> Move this vault to a new phrase</h3><p>Same vault address, same funds, new keys. Use it if the old phrase may have been seen. Afterwards the old phrase controls nothing.</p></div>
          <div className="eng-row"><button className="button button-light button-small" onClick={() => setRotPhrase(newPhrase())} disabled={!!busy}><KeyRound size={14}/> Generate new phrase</button></div>
          <textarea className="eng-input eng-textarea mono" rows={2} spellCheck={false} autoComplete="off" placeholder="New 24-word phrase (write it down before you continue)" value={rotPhrase} onChange={(e) => setRotPhrase(e.target.value)} aria-label="New phrase"/>
          <input className="eng-input" type="password" autoComplete="off" value={rotPass} onChange={(e) => setRotPass(e.target.value)} placeholder="New 25th word (optional)" aria-label="New 25th word"/>
          <div className="eng-row rot-by" role="radiogroup" aria-label="Sign the change with">
            <label className={rotBy === "primary" ? "on" : ""}><input type="radio" checked={rotBy === "primary"} onChange={() => setRotBy("primary")} disabled={st.role !== "primary"}/> Current ML-DSA-65 key</label>
            <label className={rotBy === "recovery" ? "on" : ""}><input type="radio" checked={rotBy === "recovery"} onChange={() => setRotBy("recovery")}/> SLH-DSA recovery key</label>
          </div>
          <button className="button button-dark full-button" onClick={rotate} disabled={!!busy || !rotValid || (rotBy === "primary" && st.role !== "primary")}>{busy === "rotate" ? <><Loader2 size={15} className="spin"/> {rotStep}</> : <>Rotate keys (up to 4 transactions) <ArrowRight size={15}/></>}</button>
          <p className="receipt-note">1–2 store the new public key data (skipped if it exists), 3 points the vault at the new ML-DSA-65 key ({rotBy === "primary" ? "signed by the current key" : "signed by the SLH-DSA recovery key"}), 4 moves the recovery key to the new phrase, signed by the new key. Each signed step is dry-run first.</p>
        </>}
        {rotDone && <div className="eng-alert ok"><Check size={15}/><span>Done. The vault at {short(rotDone, 8, 6)} now answers only to the new phrase. To use it: derive the new phrase, connect, then open this address below.</span></div>}
        <div className="eng-sub v2"><h3>Open a vault by address</h3><p>For a vault created elsewhere or moved to these keys by a rotation.</p></div>
        <div className="eng-row"><input className="eng-input mono" placeholder="0x… vault address" value={openAddr} onChange={(e) => setOpenAddr(e.target.value.trim())} spellCheck={false} aria-label="Vault address to open"/>
          <button className="button button-light button-small" onClick={openExisting}>Open</button>
          {manual && <button className="button button-light button-small" onClick={() => { setSt(null); setManual(null); setOpenAddr(""); }}>Use my keys&apos; address</button>}</div>
      </>}
    {dry && <div className="eng-alert ok"><FlaskConical size={15}/><span>{dry}</span></div>}
    {done.map((d) => <div key={d.hash} className="receipt-result eng-block"><div><Check size={15}/> {d.label.toUpperCase()}</div><a className="mono" href={ex(d.hash, "tx")} target="_blank" rel="noreferrer">{short(d.hash, 10, 8)} <ExternalLink size={11}/></a></div>)}
    {err && <div className="eng-alert bad"><ShieldAlert size={15}/><span>{err}</span></div>}
  </div>;
}

