import React, { useState, useEffect, useRef } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { AreaChart as RAreaChart, Area, Tooltip, ResponsiveContainer, CartesianGrid, XAxis, YAxis, ComposedChart, Bar, Scatter, ReferenceLine } from "recharts"
import axios from "axios"

const API = "/api"
const inp = "w-full border border-gray-700 bg-zinc-900 rounded-lg px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none focus:border-gray-500 transition"
const btn = "w-full bg-white text-black text-sm font-medium py-2.5 rounded-lg hover:bg-gray-200 transition disabled:opacity-40"

function fmt(n) {
  return (Number(n) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 }) + " EUX"
}

function AnimateCount({ value, className }) {
  const prevRef = useRef(0)
  const [display, setDisplay] = useState(0)
  const rafRef = useRef(null)
  useEffect(() => {
    if (value == null) return
    const from = prevRef.current
    const to = Number(value) || 0
    prevRef.current = to
    if (from === to) { setDisplay(to); return }
    const duration = 1800
    const startTime = performance.now()
    const animate = (now) => {
      const elapsed = now - startTime
      const t = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      setDisplay(from + (to - from) * eased)
      if (t < 1) { rafRef.current = requestAnimationFrame(animate) } else { setDisplay(to) }
    }
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(animate)
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [value])
  return <span className={className}>{(Number(display) || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 }) + " EUX"}</span>
}

function ProgressiveBlur({ position = "bottom" }) {
  const isTop = position === "top"
  const dir = isTop ? "bottom" : "top"
  return (
    <div
      className="pointer-events-none absolute left-0 w-full z-10 select-none"
      style={{
        [isTop ? "top" : "bottom"]: 0,
        height: "48px",
        background: "linear-gradient(to " + dir + ", rgba(0,0,0,0), rgba(0,0,0,1))",
      }}
    />
  )
}

function ScrollFade({ children, className }) {
  return (
    <div className={"relative " + (className || "")}>
      <ProgressiveBlur position="top" />
      <div className="overflow-y-auto max-h-[55vh] scrollbar-none pt-16 pb-20" style={{ scrollbarWidth: "none" }}>
        {children}
      </div>
      <ProgressiveBlur position="bottom" />
    </div>
  )
}


// Spring-animated caret input (skiper106 style)
function SmoothInput({ type = "text", placeholder, value, onChange, className, wrapperClassName, ...rest }) {
  const inputRef = useRef(null)
  const [caretLeft, setCaretLeft] = useState(0)
  const [focused, setFocused] = useState(false)
  const [hasSelection, setHasSelection] = useState(false)
  const reducedMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches

  const measureCaret = () => {
    const el = inputRef.current
    if (!el) return
    // number inputs return null for selectionStart — fall back to full value length
    const rawPos = el.selectionStart
    const pos = rawPos !== null ? rawPos : (el.value || "").length
    const sel = el.selectionEnd !== null ? el.selectionEnd : pos
    setHasSelection(sel !== pos)
    const style = window.getComputedStyle(el)
    const canvas = document.createElement("canvas")
    const ctx = canvas.getContext("2d")
    ctx.font = style.fontSize + " " + style.fontFamily
    const raw = type === "password" ? "\u2022".repeat(pos) : (el.value || "").slice(0, pos)
    const paddingLeft = parseFloat(style.paddingLeft) || 0
    const measured = ctx.measureText(raw).width
    setCaretLeft(paddingLeft + measured)
  }

  useEffect(() => {
    const handler = () => measureCaret()
    document.addEventListener("selectionchange", handler)
    return () => document.removeEventListener("selectionchange", handler)
  }, [type])

  // Re-measure whenever the controlled value changes (e.g. typing moves cursor)
  useEffect(() => {
    if (focused) {
      requestAnimationFrame(() => measureCaret())
    }
  }, [value, focused])

  const wrapBase = "relative w-full border border-gray-700 bg-zinc-900 rounded-lg overflow-hidden"

  return (
    <div className={wrapBase + (wrapperClassName ? " " + wrapperClassName : "")}>
      <input
        ref={inputRef}
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => { measureCaret(); onChange && onChange(e) }}
        onFocus={(e) => { setFocused(true); measureCaret(); rest.onFocus && rest.onFocus(e) }}
        onBlur={(e) => { setFocused(false); rest.onBlur && rest.onBlur(e) }}
        onKeyUp={measureCaret}
        onClick={measureCaret}
        className={"w-full px-3 py-2.5 text-sm text-white bg-transparent placeholder-gray-600 focus:outline-none " + (className || "")}
        style={{ caretColor: "transparent" }}
        {...rest}
      />
      {focused && !hasSelection && (
        <motion.div
          className="absolute top-1/2 pointer-events-none"
          style={{ width: 2, height: "1.1em", background: "#fff", borderRadius: 1, translateY: "-50%" }}
          animate={{ left: caretLeft }}
          transition={reducedMotion
            ? { type: "tween", duration: 0 }
            : { type: "spring", stiffness: 350, damping: 28, mass: 0.6 }}
        />
      )}
    </div>
  )
}
function LiveLineChart({ coinId, coinName, initialPrice, color }) {
  const WINDOW = 60
  const [points, setPoints] = useState(() => {
    const now = Date.now() / 1000
    return [{ time: now, value: initialPrice }]
  })
  const latestRef = useRef(initialPrice)

  useEffect(() => {
    latestRef.current = initialPrice
    const now = Date.now() / 1000
    setPoints(prev => [...prev, { time: now, value: initialPrice }].slice(-120))
  }, [initialPrice])

  useEffect(() => {
    const id = setInterval(() => {
      const drift = (Math.random() - 0.49) * latestRef.current * 0.003
      const val = Math.max(0, latestRef.current + drift)
      const now = Date.now() / 1000
      setPoints(prev => [...prev, { time: now, value: val }].slice(-120))
      latestRef.current = val
    }, 60000)
    return () => clearInterval(id)
  }, [])

  const visible = points.filter(p => p.time >= (Date.now() / 1000) - WINDOW)
  const trend = points.length > 1 ? (points[points.length-1].value >= points[0].value ? "#4ade80" : "#f87171") : (color || "#fff")
  const gradId = "lg-" + coinId

  const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"]
  const MONS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
  const fmtNum = v => { const n = Number(v)||0; if(n>=1000000) return (n/1000000).toFixed(2)+"M"; if(n>=1000) return (n/1000).toFixed(2)+"k"; return n.toFixed(2) }

  return (
    <div style={{ background: "#111827", borderRadius: 16, border: "1px solid #1f2937", overflow:"hidden", marginBottom: 12 }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", padding:"12px 16px 4px" }}>
        <span style={{ color:"#fff", fontSize:13, fontWeight:600 }}>{coinName}</span>
        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
          <div style={{ width:7, height:7, borderRadius:"50%", background:trend, boxShadow:"0 0 6px "+trend, animation:"dotpulse 1.4s ease-in-out infinite" }} />
          <span style={{ color:trend, fontSize:12, fontWeight:600 }}>{fmtNum(latestRef.current)} EUX</span>
        </div>
      </div>
      <ResponsiveContainer width="100%" height={200}>
        <RAreaChart data={visible} margin={{ top: 16, right: 8, bottom: 8, left: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={trend} stopOpacity={0.25} />
              <stop offset="100%" stopColor={trend} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1f2937" strokeDasharray="4 4" vertical={true} />
          <XAxis dataKey="time" tickCount={6} tickFormatter={v => { const d=new Date((v||0)*1000); return d.getHours()+":"+String(d.getMinutes()).padStart(2,"0") }} tick={{ fill:"#4b5563", fontSize:10 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={v => { const n=Number(v)||0; if(n>=1000000) return (n/1000000).toFixed(1)+"M"; if(n>=1000) return (n/1000).toFixed(0)+"k"; return n.toFixed(0) }} tick={{ fill:"#4b5563", fontSize:10 }} axisLine={false} tickLine={false} width={36} domain={["auto","auto"]} orientation="right" />
          <Tooltip
            cursor={{ stroke: "#6b7280", strokeWidth: 1, strokeDasharray: "0" }}
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null
              const val = Number(payload[0].value) || 0
              const t = new Date((payload[0].payload.time || Date.now()/1000) * 1000)
              const dateStr = DAYS[t.getDay()] + ", " + MONS[t.getMonth()] + " " + t.getDate()
              return (
                <div style={{ background:"#1f2937", border:"1px solid #374151", borderRadius:12, padding:"10px 14px", minWidth:170, boxShadow:"0 4px 20px rgba(0,0,0,0.5)" }}>
                  <p style={{ color:"#9ca3af", fontSize:12, margin:"0 0 10px", fontWeight:600 }}>{dateStr}</p>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                      <div style={{ width:9, height:9, borderRadius:"50%", background:trend, boxShadow:"0 0 4px "+trend }} />
                      <span style={{ color:"#9ca3af", fontSize:13 }}>value</span>
                    </div>
                    <span style={{ color:"#fff", fontSize:14, fontWeight:700 }}>{fmtNum(val)}</span>
                  </div>
                </div>
              )
            }}
          />
          <Area type="monotone" dataKey="value" stroke={trend} strokeWidth={2} fill={"url(#" + gradId + ")"} dot={false} isAnimationActive={false} activeDot={{ r: 5, fill: trend, stroke: "#111827", strokeWidth: 2 }} />
        </RAreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function BalanceChart({ transactions, currentBalance }) {
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]
  const data = React.useMemo(() => {
    if (!transactions || transactions.length < 1) return []
    const sorted = [...transactions].sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
    let bal = Number(currentBalance) || 0
    const points = []
    const rev = [...sorted].reverse()
    for (const t of rev) {
      const d = new Date(t.created_at)
      points.unshift({ label: MONTHS[d.getMonth()] + " " + d.getDate(), balance: Math.max(0, bal) })
      const amt = Number(t.amount) || 0
      if (t.type === "credit" || t.type === "crypto_sell") bal -= amt
      else bal += amt
    }
    const first = new Date(sorted[0].created_at)
    points.unshift({ label: MONTHS[first.getMonth()] + " " + first.getDate(), balance: Math.max(0, bal) })
    const now2 = new Date(); points.push({ label: MONTHS[now2.getMonth()] + " " + now2.getDate(), balance: Number(currentBalance) || 0 })
    return points
  }, [transactions, currentBalance])

  if (data.length < 2) return null

  const fmtY = (v) => {
    if (v >= 1000) return (v/1000).toFixed(0) + "k"
    return v.toFixed(0)
  }

  return (
    <div className="mb-6 rounded-2xl overflow-hidden" style={{ background: "#0d1117", padding: "16px 4px 4px", height: 190 }}>
      <ResponsiveContainer width="100%" height={170}>
        <RAreaChart data={data} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
          <defs>
            <linearGradient id="balBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.5} />
              <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.03} />
            </linearGradient>
            <linearGradient id="balGold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#1e293b" strokeDasharray="4 4" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "#9ca3af", fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload || !payload.length) return null
              return (
                <div style={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, padding: "4px 10px" }}>
                  <p style={{ color: "#fff", fontSize: 11, margin: 0 }}>{(Number(payload[0].value)||0).toLocaleString("en-IN",{minimumFractionDigits:2}) + " EUX"}</p>
                </div>
              )
            }}
          />
          <Area type="monotone" dataKey="balance" stroke="#f59e0b" strokeWidth={1.5} fill="url(#balGold)" dot={false} activeDot={{ r: 3, fill: "#f59e0b", strokeWidth: 0 }} isAnimationActive={true} animationDuration={1200} />
          <Area type="monotone" dataKey="balance" stroke="#3b82f6" strokeWidth={2} fill="url(#balBlue)" dot={false} activeDot={{ r: 4, fill: "#3b82f6", strokeWidth: 0 }} isAnimationActive={true} animationDuration={900} />
        </RAreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function DotMatrix({size=5,dotSize=6,speed=1.1}){const dots=[];for(let r=0;r<size;r++){for(let cc=0;cc<size;cc++){const delay=((r+cc)/((size-1)*2))*speed;dots.push(React.createElement("div",{key:r+"-"+cc,style:{width:dotSize,height:dotSize,borderRadius:"50%",background:"#fff",animation:"dotpulse "+speed+"s ease-in-out "+delay.toFixed(2)+"s infinite"}}))}}return React.createElement(React.Fragment,null,React.createElement("style",null,"@keyframes dotpulse{0%,100%{opacity:0.1;transform:scale(0.7)}50%{opacity:1;transform:scale(1)}}@media(prefers-reduced-motion:reduce){@keyframes dotpulse{0%,100%{opacity:0.5}}}"),React.createElement("div",{style:{display:"grid",gridTemplateColumns:"repeat("+size+","+dotSize+"px)",gap:dotSize*0.8+"px"}},dots))}
function Toast({ toasts }) {
  return (
    <div style={{ position:"fixed", top:24, left:"50%", transform:"translateX(-50%)", zIndex:999, display:"flex", flexDirection:"column", gap:8, alignItems:"center", pointerEvents:"none" }}>
      {toasts.map(t => (
        <motion.div key={t.id}
          initial={{ opacity:0, y:16, scale:0.95 }}
          animate={{ opacity:1, y:0, scale:1 }}
          exit={{ opacity:0, y:8, scale:0.95 }}
          transition={{ type:"spring", stiffness:400, damping:28 }}
          style={{ background:"#1c1c1e", border:"1px solid #2a2a2e", borderRadius:14, padding:"12px 18px", minWidth:240, maxWidth:320, boxShadow:"0 8px 32px rgba(0,0,0,0.5)" }}>
          <div style={{ display:"flex", alignItems:"flex-start", gap:10 }}>
            <span style={{ fontSize:16, marginTop:1 }}>{t.icon}</span>
            <div>
              <p style={{ color:"#fff", fontSize:13, fontWeight:600, margin:0 }}>{t.title}</p>
              {t.body && <p style={{ color:"#9ca3af", fontSize:12, margin:"2px 0 0" }}>{t.body}</p>}
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  )
}

function ChangePill({ pct }) {
  if (pct == null) return null
  const up = pct > 0; const flat = pct === 0
  const bg = flat ? "rgba(255,255,255,0.08)" : up ? "rgba(34,197,94,0.15)" : "rgba(239,68,68,0.15)"
  const col = flat ? "#9ca3af" : up ? "#4ade80" : "#f87171"
  const arrow = flat ? null : up ? "↑" : "↓"
  const label = (up ? "+" : "") + pct.toFixed(1) + "%"
  return (
    <span style={{ display:"inline-flex", alignItems:"center", gap:4, background:bg, color:col, borderRadius:999, padding:"3px 10px", fontSize:12, fontWeight:600 }}>
      {arrow && <span style={{ fontSize:11 }}>{arrow}</span>}{label}
    </span>
  )
}

function AvatarMenu({ name, onLogout }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const initials = name ? name.split(" ").map(w => w[0]).join("").slice(0,2).toUpperCase() : "?"

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener("mousedown", handler)
    return () => document.removeEventListener("mousedown", handler)
  }, [])

  return (
    <div ref={ref} style={{ position:"relative" }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ width:36, height:36, borderRadius:"50%", background:"#1e293b", border:"1.5px solid #334155", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer" }}>
        <span style={{ color:"#fff", fontSize:13, fontWeight:600 }}>{initials}</span>
      </button>
      {open && (
        <motion.div
          initial={{ opacity:0, scale:0.95, y:-6 }}
          animate={{ opacity:1, scale:1, y:0 }}
          transition={{ type:"spring", stiffness:400, damping:28 }}
          style={{ position:"absolute", right:0, top:44, background:"#ffffff", border:"1px solid #e5e7eb", borderRadius:12, minWidth:220, zIndex:50, overflow:"hidden", boxShadow:"0 4px 20px rgba(0,0,0,0.12)" }}>
          <p style={{ color:"#9ca3af", fontSize:11, padding:"12px 16px 8px", fontWeight:600, letterSpacing:"0.08em", textTransform:"uppercase" }}>My Account</p>
          {[["Profile","⌘P"],["Billing","⌘B"],["Settings","⌘S"]].map(([label, shortcut]) => (
            <button key={label} onClick={() => setOpen(false)}
              style={{ width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 16px", fontSize:14, color:"#111827", background:"none", border:"none", cursor:"pointer", textAlign:"left" }}
              onMouseEnter={e => e.currentTarget.style.background="#f9fafb"}
              onMouseLeave={e => e.currentTarget.style.background="none"}>
              <span>{label}</span>
              <span style={{ color:"#d1d5db", fontSize:12 }}>{shortcut}</span>
            </button>
          ))}
          <div style={{ borderTop:"1px solid #f3f4f6", margin:"4px 0" }} />
          <button onClick={() => { setOpen(false); onLogout() }}
            style={{ width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 16px", fontSize:14, color:"#ef4444", background:"none", border:"none", cursor:"pointer", textAlign:"left" }}
            onMouseEnter={e => e.currentTarget.style.background="#f9fafb"}
            onMouseLeave={e => e.currentTarget.style.background="none"}>
            <span>Log out</span>
            <span style={{ color:"#fca5a5", fontSize:12 }}>?Q</span>
          </button>
        </motion.div>
      )}
    </div>
  )
}

function Login({ onLogin }) {
  const [mode, setMode] = useState("login")
  const [form, setForm] = useState({ name: "", email: "", password: "" })
  const [step, setStep] = useState("form")
  const [code, setCode] = useState("")
  const [previewUrl, setPreviewUrl] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)

  const submit = async (e) => {
    e.preventDefault(); setError(""); setLoading(true)
    try {
      if (mode === "login") {
        const { data } = await axios.post(`${API}/login`, form)
        localStorage.setItem("token", data.token)
        localStorage.setItem("name", data.name)
        onLogin(data.name, data.token)
      } else {
        const { data } = await axios.post(`${API}/register`, form)
        setPreviewUrl(data.preview)
        setStep("verify")
      }
    } catch (err) { setError(err.response?.data?.error || "Something went wrong") }
    setLoading(false)
  }

  const verify = async (e) => {
    e.preventDefault(); setError(""); setLoading(true)
    try {
      const { data } = await axios.post(`${API}/verify`, { email: form.email, code })
      localStorage.setItem("token", data.token)
      localStorage.setItem("name", data.name)
      onLogin(data.name, data.token)
    } catch (err) { setError(err.response?.data?.error || "Wrong code") }
    setLoading(false)
  }

  if (step === "verify") return (
    <div className="min-h-screen bg-black flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-10">
          <div className="text-2xl font-bold text-white">EUX</div>
          <h1 className="text-2xl font-semibold text-white mt-2">Check your email</h1>
          <p className="text-white text-sm mt-1">Enter the 6-digit code sent to {form.email}</p>
        </div>
        <form onSubmit={verify} className="flex flex-col gap-5">
          <div>
            <label className="block text-xs text-white mb-1.5 tracking-wide uppercase">Verification Code</label>
            <SmoothInput className="text-center text-2xl tracking-widest" placeholder="000000" maxLength={6} value={code} onChange={e => setCode(e.target.value)} required />
          </div>
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <button type="submit" disabled={loading} className={btn}>{loading ? "Verifying..." : "Verify"}</button>
        </form>
        {previewUrl && (
          <p className="text-center text-xs text-gray-400 mt-6">
            See email: <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="text-blue-500 underline">Open inbox</a>
          </p>
        )}
        <button onClick={() => setStep("form")} className="w-full text-xs text-white mt-4 hover:text-gray-400 transition">Back</button>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-black flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-10">
          <div className="text-2xl font-bold text-white">EUX</div>
          <h1 className="text-2xl font-semibold text-white mt-2">BankApp</h1>
          <p className="text-white text-sm mt-1">Simple. Secure. EUX-powered.</p>
        </div>
        <div className="flex gap-4 mb-8 border-b border-gray-800">
          {["login","register"].map(m => (
            <button key={m} onClick={() => { setMode(m); setError(""); }}
              className={`pb-2 text-sm font-medium transition-all border-b-2 -mb-px ${mode===m ? "border-white text-white" : "border-transparent text-white hover:text-gray-400"}`}>
              {m === "login" ? "Log in" : "Register"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="flex flex-col gap-5">
          {mode === "register" && (
            <div>
              <label className="block text-xs text-white mb-1.5 tracking-wide uppercase">Name</label>
              <SmoothInput placeholder="Alice Smith" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
            </div>
          )}
          <div>
            <label className="block text-xs text-white mb-1.5 tracking-wide uppercase">Email</label>
            <SmoothInput type="email" placeholder="alice@bank.com" value={form.email} onChange={e => setForm({...form, email: e.target.value})} required />
          </div>
          <div>
            <label className="block text-xs text-white mb-1.5 tracking-wide uppercase">Password</label>
            <SmoothInput type="password" placeholder="........" value={form.password} onChange={e => setForm({...form, password: e.target.value})} required />
          </div>
          {error && <p className="text-red-400 text-xs">{error}</p>}
          <button type="submit" disabled={loading} className={btn}>
            {loading ? "Please wait..." : mode === "login" ? "Log in" : "Send verification code"}
          </button>
        </form>
        {mode === "login" && <p className="text-center text-xs text-gray-400 mt-6">alice@bank.com / alice</p>}
      </div>
    </div>
  )
}

function Dashboard({ name, token, onLogout }) {
  const [tab, setTab] = useState("home")
  const [account, setAccount] = useState(null)
  const [txns, setTxns] = useState([])
  const [coins, setCoins] = useState([])
  const [selected, setSelected] = useState(null)
  const [tradeAmt, setTradeAmt] = useState("")
  const step = selected ? (selected.price > 100000 ? 0.0001 : selected.price > 1000 ? 0.001 : 0.1) : 0.001
  const [tradeMsg, setTradeMsg] = useState({ text: "", type: "" })
  const [transfer, setTransfer] = useState({ to_account: "", amount: "", description: "" })
  const [msg, setMsg] = useState({ text: "", type: "" })
  const [loading, setLoading] = useState(false)
  const [toasts, setToasts] = useState([])
  const headers = { Authorization: `Bearer ${token}` }

  const addToast = (icon, title, body) => {
    const id = Date.now()
    setToasts(prev => [...prev, { id, icon, title, body }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3500)
  }

  const refresh = () => {
    axios.get(`${API}/account`, { headers }).then(r => setAccount(r.data))
    axios.get(`${API}/transactions`, { headers }).then(r => setTxns(r.data))
  }
  const refreshCrypto = () => axios.get(`${API}/crypto/prices`, { headers }).then(r => setCoins(r.data)).catch(() => {})

  useEffect(() => { refresh(); refreshCrypto(); }, [token])

  const doTransfer = async (e) => {
    e.preventDefault(); setMsg({ text: "", type: "" }); setLoading(true)
    try {
      const { data } = await axios.post(`${API}/transfer`, transfer, { headers })
      setAccount(a => ({ ...a, balance: data.balance }))
      setMsg({ text: "Done.", type: "success" }); addToast("✅", "Transfer sent", "EUX sent to " + transfer.to_account)
      setTransfer({ to_account: "", amount: "", description: "" })
      axios.get(`${API}/transactions`, { headers }).then(r => setTxns(r.data))
    } catch (err) { setMsg({ text: err.response?.data?.error || "Failed", type: "error" }); addToast("❌", "Transfer failed", err.response?.data?.error || "Something went wrong") }
    setLoading(false)
  }

  const doTrade = async (action) => {
    setTradeMsg({ text: "", type: "" })
    try {
      const { data } = await axios.post(`${API}/crypto/${action}`, { coin_id: selected.id, amount: tradeAmt }, { headers })
      setAccount(a => ({ ...a, balance: data.balance }))
      setTradeMsg({ text: (action === "buy" ? "Bought" : "Sold") + " at " + data.price.toLocaleString("en-IN") + " EUX", type: "success" }); addToast(action === "buy" ? "📈" : "📉", (action === "buy" ? "Bought" : "Sold") + " " + selected.symbol, data.price.toLocaleString("en-IN") + " EUX per coin")
      setTradeAmt("")
      refreshCrypto()
      axios.get(`${API}/transactions`, { headers }).then(r => setTxns(r.data))
    } catch (err) { setTradeMsg({ text: err.response?.data?.error || "Failed", type: "error" }); addToast("❌", "Trade failed", err.response?.data?.error || "Something went wrong") }
  }

  const TABS = ["home", "transactions", "transfer", "crypto"]

  return (
    <div className="min-h-screen bg-black">
      <div className="max-w-sm mx-auto px-6 pt-10 pb-20">
        <div className="flex justify-between items-start mb-10">
          <div>
            <p className="text-xs text-white uppercase tracking-wide">Welcome back</p>
            <h2 className="text-xl font-semibold text-white mt-0.5">{name}</h2>
          </div>
          <AvatarMenu name={name} onLogout={onLogout} />
        </div>

        <div className="mb-10">
          <p className="text-xs text-white uppercase tracking-wide mb-1">EUX Balance</p>
          <p className="text-4xl font-semibold text-white tracking-tight">
            {account ? <AnimateCount value={account.balance} /> : <DotMatrix size={4} dotSize={5} speed={1.1} />}
          </p>
          <p className="text-xs text-gray-400 mt-1 font-mono">{account?.account_number}</p>
        </div>


        {txns.length > 0 && account && (() => {
          const credited = txns.reduce((s,t) => t.type==="credit"||t.type==="crypto_sell" ? s+(Number(t.amount)||0) : s, 0)
          const debited = txns.reduce((s,t) => t.type!=="credit"&&t.type!=="crypto_sell" ? s+(Number(t.amount)||0) : s, 0)
          const bal = Number(account.balance)||1
          const inPct = (credited/bal)*100
          const outPct = (debited/bal)*100
          return (
            <div style={{ display:"flex", gap:8, marginBottom:12, flexWrap:"wrap" }}>
              <ChangePill pct={inPct} />
              <ChangePill pct={-outPct} />
            </div>
          )
        })()}
        <BalanceChart transactions={txns} currentBalance={account?.balance} />

        <div className="relative flex gap-1 mb-8 bg-zinc-900 rounded-xl p-1">
          {TABS.map(t => (
            <button key={t} onClick={() => setTab(t)}
              className="relative z-10 flex-1 py-2 text-xs font-medium capitalize text-center whitespace-nowrap transition-colors duration-200"
              style={{ color: tab === t ? "#fff" : "#6b7280" }}>
              {tab === t && (
                <motion.span
                  layoutId="nav-pill"
                  className="absolute inset-0 bg-zinc-700 rounded-lg"
                  style={{ zIndex: -1 }}
                  transition={{ type: "spring", stiffness: 350, damping: 32, bounce: 0 }}
                />
              )}
              {t}
            </button>
          ))}
        </div>

        {tab === "home" && (
          <div className="space-y-1">
            <div className="flex justify-between py-3 border-b border-gray-900">
              <span className="text-sm text-white">Account</span>
              <span className="text-sm text-white font-mono">{account?.account_number}</span>
            </div>
            <div className="flex justify-between py-3">
              <span className="text-sm text-white">Balance</span>
              <span className="text-sm text-white font-medium">
                {account ? <AnimateCount value={account.balance} /> : <DotMatrix size={4} dotSize={5} speed={1.1} />}
              </span>
            </div>

          </div>
        )}

        {tab === "transactions" && (
          <ScrollFade>
            {txns.length === 0 && <p className="text-sm text-gray-400 py-4">No transactions yet.</p>}
            {txns.map(t => {
              const isDebit = t.type === "crypto_buy" || (t.from_account === account?.account_number && t.type !== "crypto_sell")
              return (
                <div key={t.id} className="flex justify-between items-center py-3.5 border-b border-gray-900 last:border-0">
                  <div>
                    <p className="text-sm text-white">{t.description || t.type}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{new Date(t.created_at).toLocaleDateString()}</p>
                  </div>
                  <span className={`text-sm font-medium ${isDebit ? "text-red-500" : "text-green-400"}`}>
                    {isDebit ? "-" : "+"}{fmt(t.amount)}
                  </span>
                </div>
              )
            })}
          </ScrollFade>
        )}

        {tab === "transfer" && (
          <form onSubmit={doTransfer} className="flex flex-col gap-5">
            {[
              { label: "To account", key: "to_account", placeholder: "ACC000002", type: "text" },
              { label: "Amount (EUX)", key: "amount", placeholder: "500", type: "number" },
              { label: "Description", key: "description", placeholder: "Optional", type: "text" }
            ].map(f => (
              <div key={f.key}>
                <label className="block text-xs text-white mb-1.5 tracking-wide uppercase">{f.label}</label>
                <SmoothInput type={f.type} placeholder={f.placeholder} value={transfer[f.key]} onChange={e => setTransfer({...transfer, [f.key]: e.target.value})} required={f.key !== "description"} min={f.type === "number" ? 1 : undefined} />
              </div>
            ))}
            {msg.text && <p className={`text-xs ${msg.type === "success" ? "text-green-400" : "text-red-400"}`}>{msg.text}</p>}
            <button type="submit" disabled={loading} className={btn}>{loading ? "Sending..." : "Send EUX"}</button>
          </form>
        )}

        {tab === "crypto" && (
          <div>
            <div className="flex justify-between items-center mb-4">
              <p className="text-xs text-white uppercase tracking-wide">Live prices (EUX)</p>
              <button onClick={refreshCrypto} className="text-xs text-white hover:text-gray-400 transition">Refresh</button>
            </div>
            <ScrollFade>
              {coins.length === 0 && React.createElement("div",{className:"flex justify-center py-8"},React.createElement(DotMatrix,{size:5,dotSize:6,speed:1.1}))}
              {coins.map(c => (
                <button key={c.id} onClick={() => { setSelected(c); setTradeAmt(""); setTradeMsg({ text: "", type: "" }) }}
                  className={`w-full flex justify-between items-center py-3.5 border-b border-gray-900 last:border-0 text-left transition ${selected?.id === c.id ? "opacity-100" : "opacity-80 hover:opacity-100"}`}>
                  <div>
                    <p className="text-sm text-white font-medium">{c.name} <span className="text-white text-xs">{c.symbol}</span></p>
                    {c.holding > 0 && <p className="text-xs text-white mt-0.5">{c.holding} {c.symbol}</p>}
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-white">{fmt(c.price)}</p>
                    <ChangePill pct={c.change24h} />
                  </div>
                </button>
              ))}
            </ScrollFade>
            {selected && (
              <div className="mt-6 p-4 border border-gray-800 rounded-lg">
                <p className="text-white text-sm font-medium mb-2">Trade {selected.name}</p>
                <LiveLineChart coinId={selected.id} coinName={selected.name} initialPrice={selected.price} />
                <label className="block text-xs text-white mb-1.5 tracking-wide uppercase">Amount ({selected.symbol})</label>
                <div className="flex items-center bg-zinc-900 border border-gray-700 rounded-lg mb-4 overflow-hidden">
                  <button type="button" onClick={() => setTradeAmt(a => String(Math.max(0, Math.round((parseFloat(a||0) - step) * 1e8) / 1e8)))}
                    className="px-4 py-3 text-white text-lg hover:bg-zinc-800 transition select-none">-</button>
                  <SmoothInput className="bg-transparent text-center py-3" wrapperClassName="flex-1 border-none rounded-none" type="number" placeholder="0.001" min="0.000001" step="any" value={tradeAmt} onChange={e => setTradeAmt(e.target.value)} />
                  <button type="button" onClick={() => setTradeAmt(a => String(Math.round((parseFloat(a||0) + step) * 1e8) / 1e8))}
                    className="px-4 py-3 text-white text-lg hover:bg-zinc-800 transition select-none">+</button>
                </div>
                {tradeAmt && <p className="text-xs text-white mb-4">approx. {fmt(parseFloat(tradeAmt || 0) * selected.price)}</p>}
                <div className="flex gap-2">
                  <button onClick={() => doTrade("buy")} className="flex-1 bg-white text-black text-sm font-medium py-2 rounded-lg hover:bg-gray-200 transition">Buy</button>
                  <button onClick={() => doTrade("sell")} className="flex-1 border border-gray-700 text-white text-sm font-medium py-2 rounded-lg hover:border-gray-500 transition">Sell</button>
                </div>
                {tradeMsg.text && <p className={`text-xs mt-3 ${tradeMsg.type === "success" ? "text-green-400" : "text-red-400"}`}>{tradeMsg.text}</p>}
              </div>
            )}
          </div>
        )}
      </div>
      <AnimatePresence>{toasts.length > 0 && <Toast toasts={toasts} />}</AnimatePresence>
    </div>
  )
}

export default function App() {
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem("token")
    const name = localStorage.getItem("name")
    return token ? { name, token } : null
  })
  const login = (name, token) => setUser({ name, token })
  const logout = () => { localStorage.clear(); setUser(null) }
  return user
    ? <Dashboard name={user.name} token={user.token} onLogout={logout} />
    : <Login onLogin={login} />
}




