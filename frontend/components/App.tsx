"use client";
import { useEffect, useState } from "react";
import { useAccount, useReadContract, useWriteContract, useWaitForTransactionReceipt } from "wagmi";
import { parseEther, formatEther } from "viem";
import { ConnectButton } from "./ConnectButton";

const ADDR = (process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "0x0") as `0x${string}`;
const ABI = [
  { name: "create", type: "function", stateMutability: "nonpayable", inputs: [{ name: "question", type: "string" }, { name: "optA", type: "string" }, { name: "optB", type: "string" }, { name: "durationHours", type: "uint256" }], outputs: [] },
  { name: "bet", type: "function", stateMutability: "payable", inputs: [{ name: "id", type: "uint256" }, { name: "option", type: "uint8" }], outputs: [] },
  { name: "resolve", type: "function", stateMutability: "nonpayable", inputs: [{ name: "id", type: "uint256" }, { name: "result", type: "uint8" }], outputs: [] },
  { name: "claim", type: "function", stateMutability: "nonpayable", inputs: [{ name: "id", type: "uint256" }], outputs: [] },
  { name: "getEvent", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }], outputs: [{ type: "tuple", components: [{ name: "creator", type: "address" }, { name: "question", type: "string" }, { name: "optionA", type: "string" }, { name: "optionB", type: "string" }, { name: "poolA", type: "uint256" }, { name: "poolB", type: "uint256" }, { name: "endTime", type: "uint256" }, { name: "result", type: "uint8" }, { name: "resolved", type: "bool" }, { name: "createdAt", type: "uint256" }] }] },
  { name: "getMyBets", type: "function", stateMutability: "view", inputs: [{ name: "id", type: "uint256" }, { name: "user", type: "address" }], outputs: [{ type: "uint256" }, { type: "uint256" }] },
  { name: "claimed", type: "function", stateMutability: "view", inputs: [{ name: "", type: "uint256" }, { name: "", type: "address" }], outputs: [{ type: "bool" }] },
  { name: "totalEvents", type: "function", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;

const fmt = (a: string) => `${a.slice(0,6)}...${a.slice(-4)}`;

export default function App() {
  const { address, isConnected } = useAccount();
  const [tab, setTab] = useState<"browse"|"create">("browse");
  const [viewId, setViewId] = useState("0");
  const [betAmt, setBetAmt] = useState("1");
  const [form, setForm] = useState({ question: "", optA: "Yes", optB: "No", hours: "24" });

  const { data: total, refetch: rTotal } = useReadContract({ address: ADDR, abi: ABI, functionName: "totalEvents" });
  const { data: ev, refetch: rEvent } = useReadContract({ address: ADDR, abi: ABI, functionName: "getEvent", args: [BigInt(viewId || "0")] });
  const { data: myBets, refetch: rBets } = useReadContract({ address: ADDR, abi: ABI, functionName: "getMyBets", args: ev && address ? [BigInt(viewId), address] : undefined, query: { enabled: !!ev && !!address } });
  const { data: isClaimed } = useReadContract({ address: ADDR, abi: ABI, functionName: "claimed", args: ev && address ? [BigInt(viewId), address] : undefined, query: { enabled: !!ev && !!address } });

  const { writeContract, data: txHash, isPending, reset } = useWriteContract();
  const { isSuccess, isLoading: isConfirming } = useWaitForTransactionReceipt({ hash: txHash, query: { enabled: !!txHash } });

  useEffect(() => {
    if (!isSuccess) return;
    rTotal(); rEvent(); rBets();
    setForm({ question: "", optA: "Yes", optB: "No", hours: "24" }); reset(); setTab("browse");
  }, [isSuccess]); // eslint-disable-line

  const busy = isPending || isConfirming;
  const now = BigInt(Math.floor(Date.now() / 1000));
  const active = ev && ev.endTime > now;
  const ended = ev && ev.endTime <= now;
  const isCreator = address?.toLowerCase() === ev?.creator.toLowerCase();
  const totalPool = ev ? ev.poolA + ev.poolB : 0n;
  const pctA = totalPool > 0n && ev ? Math.round(Number(ev.poolA * 100n / totalPool)) : 50;
  const myBetA = myBets?.[0] ?? 0n;
  const myBetB = myBets?.[1] ?? 0n;
  const canClaim = ev?.resolved && !isClaimed && ((ev.result === 1 && myBetA > 0n) || (ev.result === 2 && myBetB > 0n));

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🔮</span>
          <span className="font-bold text-lg">Arc Predict</span>
          <span className="text-xs bg-pink-500/20 text-pink-400 border border-pink-500/30 px-2 py-0.5 rounded-full">{total?.toString() ?? "0"} markets</span>
        </div>
        <ConnectButton />
      </header>

      <main className="flex-1 max-w-xl mx-auto w-full px-4 py-8 space-y-6">
        <div className="text-center space-y-1">
          <h1 className="text-4xl font-extrabold bg-gradient-to-br from-pink-400 to-rose-500 bg-clip-text text-transparent">Predict & Win 🔮</h1>
          <p className="text-gray-400 text-sm">Bet USDC on outcomes on Arc Network</p>
        </div>

        {busy && <div className="text-center text-sm text-pink-400 bg-pink-500/10 border border-pink-500/20 rounded-xl py-3 animate-pulse">{isPending ? "Confirm in wallet..." : "Processing..."}</div>}

        <div className="flex gap-2">
          {(["browse","create"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 rounded-xl text-sm font-semibold capitalize transition-all ${tab===t?"bg-pink-500 text-white":"bg-gray-800 text-gray-400 hover:bg-gray-700"}`}>{t === "create" ? "Create Market" : "Browse"}</button>
          ))}
        </div>

        {tab === "create" && (
          <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
            {[["question","Question","Will BTC reach $100k?"],["optA","Option A","Yes"],["optB","Option B","No"]].map(([k,label,ph]) => (
              <div key={k} className="space-y-1">
                <label className="text-xs text-gray-500 uppercase tracking-wider">{label}</label>
                <input value={(form as any)[k]} onChange={e => setForm(f=>({...f,[k]:e.target.value}))} placeholder={ph} className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-pink-500" />
              </div>
            ))}
            <div className="space-y-1">
              <label className="text-xs text-gray-500 uppercase tracking-wider">Duration</label>
              <div className="flex gap-2">
                {[["1","1h"],["24","1d"],["72","3d"],["168","7d"]].map(([h,l]) => (
                  <button key={h} onClick={() => setForm(f=>({...f,hours:h}))} className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-all ${form.hours===h?"bg-pink-500 border-pink-500 text-white":"bg-gray-800 border-gray-700 text-gray-400 hover:border-pink-500"}`}>{l}</button>
                ))}
              </div>
            </div>
            <button onClick={() => writeContract({ address: ADDR, abi: ABI, functionName: "create", args: [form.question, form.optA, form.optB, BigInt(form.hours||"1")] })} disabled={!isConnected||busy||!form.question} className="w-full py-3 font-bold rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 text-white hover:opacity-90 disabled:opacity-40 transition-all">
              {busy ? "Creating..." : "Create Market 🔮"}
            </button>
          </div>
        )}

        {tab === "browse" && (
          <div className="space-y-4">
            <input value={viewId} onChange={e => setViewId(e.target.value)} placeholder="Market ID" type="number" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-pink-500" />
            {ev && (
              <div className="bg-gray-900 border border-gray-800 rounded-2xl p-6 space-y-4">
                <div className="flex justify-between items-start">
                  <h3 className="font-bold text-lg flex-1 mr-2">{ev.question}</h3>
                  <span className={`text-xs px-2 py-1 rounded-full font-semibold shrink-0 ${ev.resolved?"bg-blue-500/20 text-blue-400":active?"bg-pink-500/20 text-pink-400":"bg-yellow-500/20 text-yellow-400"}`}>{ev.resolved?"Resolved":active?"Active":"Awaiting"}</span>
                </div>

                <div className="space-y-2">
                  <div className="flex gap-2 text-sm">
                    <span className={`flex-1 text-center font-semibold py-1 rounded-lg ${ev.result===1?"bg-green-500/20 text-green-400":"text-gray-300"}`}>A: {ev.optionA}</span>
                    <span className={`flex-1 text-center font-semibold py-1 rounded-lg ${ev.result===2?"bg-green-500/20 text-green-400":"text-gray-300"}`}>B: {ev.optionB}</span>
                  </div>
                  <div className="h-3 bg-gray-800 rounded-full overflow-hidden flex">
                    <div className="h-full bg-gradient-to-r from-pink-500 to-rose-500 transition-all" style={{ width: `${pctA}%` }} />
                    <div className="h-full bg-gray-600 transition-all" style={{ width: `${100-pctA}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>{formatEther(ev.poolA)} USDC ({pctA}%)</span>
                    <span>Total: {formatEther(totalPool)} USDC</span>
                    <span>{formatEther(ev.poolB)} USDC ({100-pctA}%)</span>
                  </div>
                </div>

                {(myBetA > 0n || myBetB > 0n) && (
                  <div className="text-sm text-pink-400 text-center">Your bets: A={formatEther(myBetA)} B={formatEther(myBetB)} USDC</div>
                )}

                {active && (
                  <div className="space-y-2">
                    <input value={betAmt} onChange={e => setBetAmt(e.target.value)} type="number" placeholder="Bet amount (USDC)" className="w-full bg-gray-800 border border-gray-700 rounded-xl px-4 py-2 text-sm focus:outline-none" />
                    <div className="flex gap-2">
                      <button onClick={() => writeContract({ address: ADDR, abi: ABI, functionName: "bet", args: [BigInt(viewId), 1], value: parseEther(betAmt||"0") })} disabled={!isConnected||busy} className="flex-1 py-2.5 bg-pink-500 text-white font-bold rounded-xl hover:bg-pink-400 disabled:opacity-40">{busy?"...":"Bet A"}</button>
                      <button onClick={() => writeContract({ address: ADDR, abi: ABI, functionName: "bet", args: [BigInt(viewId), 2], value: parseEther(betAmt||"0") })} disabled={!isConnected||busy} className="flex-1 py-2.5 bg-gray-700 text-white font-bold rounded-xl hover:bg-gray-600 disabled:opacity-40">{busy?"...":"Bet B"}</button>
                    </div>
                  </div>
                )}
                {ended && !ev.resolved && isCreator && (
                  <div className="flex gap-2">
                    <button onClick={() => writeContract({ address: ADDR, abi: ABI, functionName: "resolve", args: [BigInt(viewId), 1] })} disabled={busy} className="flex-1 py-2.5 bg-green-500 text-black font-bold rounded-xl hover:bg-green-400 disabled:opacity-40">{busy?"...":"A Won"}</button>
                    <button onClick={() => writeContract({ address: ADDR, abi: ABI, functionName: "resolve", args: [BigInt(viewId), 2] })} disabled={busy} className="flex-1 py-2.5 bg-green-500 text-black font-bold rounded-xl hover:bg-green-400 disabled:opacity-40">{busy?"...":"B Won"}</button>
                  </div>
                )}
                {canClaim && <button onClick={() => writeContract({ address: ADDR, abi: ABI, functionName: "claim", args: [BigInt(viewId)] })} disabled={busy} className="w-full py-3 bg-yellow-500 text-black font-bold rounded-xl hover:bg-yellow-400 disabled:opacity-40">{busy?"...":"🏆 Claim Winnings"}</button>}
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-gray-800 py-4 text-center text-gray-600 text-xs">
        Built on <a href="https://arc.network" target="_blank" rel="noopener noreferrer" className="text-pink-400 hover:underline">Arc Network</a>
      </footer>
    </div>
  );
}
