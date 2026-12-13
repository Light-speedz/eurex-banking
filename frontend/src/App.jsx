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
          {[["Profile","P"],["Billing","B"],["Settings","S"]].map(([label, shortcut]) => (
            <button key={label} onClick={() => setOpen(false)}
              style={{ width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 16px", fontSize:14, color:"#111827", background:"none", border:"none", cursor:"pointer", textAlign:"left" }}
              onMouseEnter={e => e.currentTarget.style.background="#f9fafb"}
              onMouseLeave={e => e.currentTarget.style.background="none"}>
              <span>{label}</span>
              <span style={{ color:"#9ca3af", fontSize:11, background:"#f3f4f6", border:"1px solid #e5e7eb", borderRadius:4, padding:"1px 6px", fontFamily:"monospace" }}>{shortcut}</span>
            </button>
          ))}
          <div style={{ borderTop:"1px solid #f3f4f6", margin:"4px 0" }} />
          <button onClick={() => { setOpen(false); onLogout() }}
            style={{ width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 16px", fontSize:14, color:"#ef4444", background:"none", border:"none", cursor:"pointer", textAlign:"left" }}
            onMouseEnter={e => e.currentTarget.style.background="#f9fafb"}
            onMouseLeave={e => e.currentTarget.style.background="none"}>
            <span>Log out</span>
            <span style={{ color:"#f87171", fontSize:11, background:"#fff5f5", border:"1px solid #fecaca", borderRadius:4, padding:"1px 6px", fontFamily:"monospace" }}>Q</span>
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

function useWindowWidth() {
  const [w, setW] = React.useState(window.innerWidth)
  React.useEffect(() => {
    const h = () => setW(window.innerWidth)
    window.addEventListener("resize", h)
    return () => window.removeEventListener("resize", h)
  }, [])
  return w
}

const NAV_ITEMS = [
  { id:"home", label:"Home", icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg> },
  { id:"transactions", label:"Transactions", icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg> },
  { id:"transfer", label:"Transfer", icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg> },
  { id:"crypto", label:"Crypto", icon: <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11.767 19.089c4.924.868 6.14-6.025 1.216-6.894m-1.216 6.894L5.86 18.047m5.908 1.042-.347 1.97m1.563-8.864c4.924.869 6.14-6.025 1.215-6.893m-1.215 6.893-3.94-.694m5.155-6.2L8.29 4.26m5.908 1.042.348-1.97M7.48 20.364l3.126-17.727"/></svg> }
]

// Mobile bottom tab bar (< 768px)
function BottomTabBar({ tab, setTab }) {
  const activeIdx = NAV_ITEMS.findIndex(i => i.id === tab)
  return (
    <div style={{ position:"sticky", bottom:0, left:0, right:0, zIndex:100, background:"#0a0a0a", borderTop:"1px solid #1a1a1a" }}>
      <div style={{ display:"flex", padding:"6px 8px", gap:2, position:"relative" }}>
        {/* Sliding pill indicator */}
        <div style={{
          position:"absolute",
          top:6,
          left: `calc(8px + ${activeIdx} * (100% - 16px) / ${NAV_ITEMS.length})`,
          width: `calc((100% - 16px) / ${NAV_ITEMS.length})`,
          bottom:6,
          background:"#1a1a1a",
          borderRadius:10,
          transition:"left 0.25s cubic-bezier(0.4,0,0.2,1)",
          pointerEvents:"none"
        }} />
        {NAV_ITEMS.map(item => (
          <button key={item.id} onClick={() => setTab(item.id)}
            style={{ flex:1, display:"flex", flexDirection:"column", alignItems:"center", gap:3, padding:"9px 4px 7px", background:"none", border:"none", cursor:"pointer", color: tab===item.id ? "#fff" : "#555", transition:"color 0.2s", position:"relative", zIndex:1, borderRadius:10 }}>
            {item.icon}
            <span style={{ fontSize:10, fontWeight: tab===item.id ? 600 : 400 }}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

// Sidebar (>= 768px) � icon-only on tablet (768-1023), expanded on desktop (>= 1024)
function SidebarNav({ tab, setTab, name, onLogout }) {
  const w = useWindowWidth()
  const isTablet = w >= 768 && w < 1024
  const [manualOpen, setManualOpen] = React.useState(null)
  const open = manualOpen !== null ? manualOpen : !isTablet
  const initials = name ? name.split(" ").map(x=>x[0]).join("").slice(0,2).toUpperCase() : "?"
  return (
    <motion.div animate={{ width: open ? 220 : 64 }} transition={{ type:"spring", stiffness:300, damping:30 }}
      style={{ background:"#0a0a0a", borderRight:"1px solid #1a1a1a", display:"flex", flexDirection:"column", overflow:"hidden", flexShrink:0, minHeight:"100vh" }}>
      <div style={{ display:"flex", alignItems:"center", justifyContent: open ? "space-between" : "center", padding:"20px 12px 16px", borderBottom:"1px solid #1a1a1a" }}>
        {open && <span style={{ fontFamily:"'Dancing Script',cursive", fontSize:22, fontWeight:700, color:"#fff", whiteSpace:"nowrap" }}>eurex</span>}
        <button onClick={() => setManualOpen(o => o === null ? !open : !o)}
          style={{ background:"#1a1a1a", border:"none", borderRadius:6, width:28, height:28, display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer", flexShrink:0 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
      </div>
      <div style={{ flex:1, padding:"10px 8px", display:"flex", flexDirection:"column", gap:2 }}>
        {NAV_ITEMS.map(item => (
          <button key={item.id} onClick={() => setTab(item.id)}
            style={{ display:"flex", alignItems:"center", gap:10, padding:"10px", borderRadius:8, border:"none", cursor:"pointer", background: tab===item.id ? "#1a1a1a" : "transparent", width:"100%", color: tab===item.id ? "#fff" : "#666", transition:"all 0.15s", justifyContent: open ? "flex-start" : "center" }}>
            <span style={{ flexShrink:0 }}>{item.icon}</span>
            {open && <span style={{ fontSize:13, fontWeight: tab===item.id ? 500 : 400, whiteSpace:"nowrap" }}>{item.label}</span>}
          </button>
        ))}
      </div>
      <div style={{ borderTop:"1px solid #1a1a1a", padding:"10px 8px", position:"relative" }}>
        <div
          style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 10px", cursor:"pointer", borderRadius:8, transition:"background 0.15s" }}
          onMouseEnter={e => { e.currentTarget.querySelector('.avatar-menu').style.display='block' }}
          onMouseLeave={e => { e.currentTarget.querySelector('.avatar-menu').style.display='none' }}
        >
          <div style={{ width:32, height:32, borderRadius:"50%", background:"#1e293b", border:"1px solid #334155", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0 }}>
            <span style={{ color:"#fff", fontSize:11, fontWeight:600 }}>{initials}</span>
          </div>
          {open && <div style={{ overflow:"hidden", flex:1 }}>
            <p style={{ color:"#fff", fontSize:12, fontWeight:500, margin:0, whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{name}</p>
            <p style={{ color:"#555", fontSize:11, margin:0 }}>EUX Account</p>
          </div>}
          {/* Dropdown */}
          <div className="avatar-menu" style={{ display:"none", position:"absolute", bottom:"56px", left:"8px", background:"#111", border:"1px solid #2a2a2a", borderRadius:12, padding:"6px", minWidth:180, boxShadow:"0 8px 32px rgba(0,0,0,0.6)", zIndex:999 }}>
            <p style={{ color:"#555", fontSize:10, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.1em", padding:"6px 10px 4px", margin:0 }}>My Account</p>
            {[["??","Profile"],["??","Billing"],["??","Settings"]].map(([icon,label]) => (
              <div key={label} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 10px", borderRadius:8, cursor:"pointer", color:"#ccc", fontSize:13 }}
                onMouseEnter={e => e.currentTarget.style.background="#1a1a1a"}
                onMouseLeave={e => e.currentTarget.style.background="transparent"}
              >
                <span style={{ fontSize:14 }}>{icon}</span>
                <span>{label}</span>
              </div>
            ))}
            <div style={{ borderTop:"1px solid #1a1a1a", marginTop:4, paddingTop:4 }}>
              <div onClick={onLogout} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 10px", borderRadius:8, cursor:"pointer", color:"#ef4444", fontSize:13 }}
                onMouseEnter={e => e.currentTarget.style.background="#1a1a1a"}
                onMouseLeave={e => e.currentTarget.style.background="transparent"}
              >
                <span style={{ fontSize:14 }}>??</span>
                <span>Log out</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  )
}

function Dashboard({ name, token, onLogout }) {
  const [tab, setTab] = useState("home")
  const [account, setAccount] = useState(null)
  const [txns, setTxns] = useState([])
  const [coins, setCoins] = useState([])
  const [coinSearch, setCoinSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [tradeAmt, setTradeAmt] = useState("")
  const step = selected ? (selected.price > 100000 ? 0.0001 : selected.price > 1000 ? 0.001 : 0.1) : 0.001
  const [tradeMsg, setTradeMsg] = useState({ text: "", type: "" })
  const [transfer, setTransfer] = useState({ to_account: "", amount: "", description: "" })
  const [msg, setMsg] = useState({ text: "", type: "" })
  const [loading, setLoading] = useState(false)
  const [toasts, setToasts] = useState([])
  const [phoneOs, setPhoneOs] = useState("ios")
  const [viewMode, setViewMode] = React.useState("phone")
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
  const w = useWindowWidth()
  const isMobile = w < 768


  const initials = name ? name.split(" ").map(x=>x[0]).join("").slice(0,2).toUpperCase() : "?"

  // shared tab content JSX
  const tabContent = (
    <div style={{ padding: viewMode==="phone" ? "24px 16px 100px" : "32px 40px 60px", maxWidth: viewMode==="phone" ? "100%" : 760, margin:"0 auto" }}>
      <div style={{ position:"relative", marginBottom:32 }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start" }}>
          <p style={{ color:"#888", fontSize:11, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:4 }}>EUX Balance</p>
          <div style={{ position:"relative" }}
            onMouseEnter={e => e.currentTarget.querySelector(".av-menu").style.display="block"}
            onMouseLeave={e => e.currentTarget.querySelector(".av-menu").style.display="none"}>
            <div style={{ width:36, height:36, borderRadius:"50%", background:"#1e293b", border:"1px solid #334155", display:"flex", alignItems:"center", justifyContent:"center", cursor:"pointer" }}>
              <span style={{ color:"#fff", fontSize:12, fontWeight:600 }}>{initials}</span>
            </div>
            <div className="av-menu" style={{ display:"none", position:"absolute", top:42, right:0, background:"#111", border:"1px solid #2a2a2a", borderRadius:12, padding:"6px", minWidth:160, boxShadow:"0 8px 32px rgba(0,0,0,0.6)", zIndex:999 }}>
              <p style={{ color:"#555", fontSize:10, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.1em", padding:"6px 10px 4px", margin:0 }}>My Account</p>
              {[["??","Profile"],["??","Billing"],["??","Settings"]].map(([icon,label]) => (
                <div key={label} style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 10px", borderRadius:8, cursor:"pointer", color:"#ccc", fontSize:13 }}
                  onMouseEnter={e => e.currentTarget.style.background="#1a1a1a"}
                  onMouseLeave={e => e.currentTarget.style.background="transparent"}>
                  <span>{icon}</span><span>{label}</span>
                </div>
              ))}
              <div style={{ borderTop:"1px solid #1a1a1a", marginTop:4, paddingTop:4 }}>
                <div onClick={onLogout} style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 10px", borderRadius:8, cursor:"pointer", color:"#ef4444", fontSize:13 }}
                  onMouseEnter={e => e.currentTarget.style.background="#1a1a1a"}
                  onMouseLeave={e => e.currentTarget.style.background="transparent"}>
                  <span>??</span><span>Log out</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p style={{ fontSize:36, fontWeight:600, color:"#fff", letterSpacing:"-0.02em", margin:"4px 0" }}>
          {account ? <AnimateCount value={account.balance} /> : <DotMatrix size={4} dotSize={5} speed={1.1} />}
        </p>
        <p style={{ color:"#555", fontSize:11, fontFamily:"monospace" }}>{account?.account_number}</p>
      </div>

      {txns.length > 0 && account && (() => {
        const credited = txns.reduce((s,t) => t.type==="credit"||t.type==="crypto_sell" ? s+(Number(t.amount)||0) : s, 0)
        const debited  = txns.reduce((s,t) => t.type!=="credit"&&t.type!=="crypto_sell" ? s+(Number(t.amount)||0) : s, 0)
        const bal = Number(account.balance)||1
        return <div style={{ display:"flex", gap:8, marginBottom:12, flexWrap:"wrap" }}><ChangePill pct={(credited/bal)*100} /><ChangePill pct={-(debited/bal)*100} /></div>
      })()}

      <BalanceChart transactions={txns} currentBalance={account?.balance} />

      {tab === "home" && (
        <div>
          <div style={{ display:"flex", justifyContent:"space-between", padding:"12px 0", borderBottom:"1px solid #1a1a1a" }}>
            <span style={{ color:"#fff", fontSize:14 }}>Account</span>
            <span style={{ color:"#fff", fontSize:14, fontFamily:"monospace" }}>{account?.account_number}</span>
          </div>
          <div style={{ display:"flex", justifyContent:"space-between", padding:"12px 0" }}>
            <span style={{ color:"#fff", fontSize:14 }}>Balance</span>
            <span style={{ color:"#fff", fontSize:14, fontWeight:500 }}>
              {account ? <AnimateCount value={account.balance} /> : <DotMatrix size={4} dotSize={5} speed={1.1} />}
            </span>
          </div>
        </div>
      )}

      {tab === "transactions" && (
        <ScrollFade>
          {txns.length === 0 && <p style={{ color:"#666", fontSize:14, padding:"16px 0" }}>No transactions yet.</p>}
          {txns.map(t => {
            const isDebit = t.type==="crypto_buy" || (t.from_account===account?.account_number && t.type!=="crypto_sell")
            return (
              <div key={t.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"14px 0", borderBottom:"1px solid #1a1a1a" }}>
                <div>
                  <p style={{ color:"#fff", fontSize:14 }}>{t.description || t.type}</p>
                  <p style={{ color:"#555", fontSize:12, marginTop:2 }}>{new Date(t.created_at).toLocaleDateString()}</p>
                </div>
                <span style={{ fontSize:14, fontWeight:500, color: isDebit ? "#ef4444" : "#4ade80" }}>
                  {isDebit ? "-" : "+"}{fmt(t.amount)}
                </span>
              </div>
            )
          })}
        </ScrollFade>
      )}

      {tab === "transfer" && (
        <form onSubmit={doTransfer} style={{ display:"flex", flexDirection:"column", gap:20 }}>
          {[
            { label:"To account", key:"to_account", placeholder:"ACC000002", type:"text" },
            { label:"Amount (EUX)", key:"amount", placeholder:"500", type:"number" },
            { label:"Description", key:"description", placeholder:"Optional", type:"text" }
          ].map(f => (
            <div key={f.key}>
              <label style={{ display:"block", color:"#fff", fontSize:11, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:6 }}>{f.label}</label>
              <SmoothInput type={f.type} placeholder={f.placeholder} value={transfer[f.key]} onChange={e => setTransfer({...transfer, [f.key]: e.target.value})} required={f.key !== "description"} min={f.type==="number" ? 1 : undefined} />
            </div>
          ))}
          {msg.text && <p style={{ fontSize:12, color: msg.type==="success" ? "#4ade80" : "#ef4444" }}>{msg.text}</p>}
          <button type="submit" disabled={loading} className={btn}>{loading ? "Sending..." : "Send EUX"}</button>
        </form>
      )}

      {tab === "crypto" && (
        <div>
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
            <p style={{ color:"#fff", fontSize:11, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.08em" }}>Live prices (EUX)</p>
          </div>
          <div style={{ position:"relative", marginBottom:12 }}>
            <svg style={{ position:"absolute", left:12, top:"50%", transform:"translateY(-50%)", pointerEvents:"none" }} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input value={coinSearch} onChange={e => setCoinSearch(e.target.value)} placeholder="Search..." style={{ width:"100%", background:"#1c1c1c", border:"1px solid #2a2a2a", borderRadius:999, padding:"10px 16px 10px 36px", color:"#fff", fontSize:14, outline:"none", boxSizing:"border-box" }} />
          </div>
          <ScrollFade>
            {coins.length === 0 && React.createElement("div",{style:{display:"flex",justifyContent:"center",padding:"32px 0"}},React.createElement(DotMatrix,{size:5,dotSize:6,speed:1.1}))}
            {coins.filter(c => c.name.toLowerCase().includes(coinSearch.toLowerCase()) || c.symbol.toLowerCase().includes(coinSearch.toLowerCase())).map(c => (
              <button key={c.id} onClick={() => { setSelected(c); setTradeAmt(""); setTradeMsg({ text:"", type:"" }) }}
                style={{ width:"100%", display:"flex", justifyContent:"space-between", alignItems:"center", padding:"14px 0", borderBottom:"1px solid #1a1a1a", background:"none", border_bottom:"1px solid #1a1a1a", cursor:"pointer", textAlign:"left", opacity: selected?.id===c.id ? 1 : 0.8 }}>
                <div>
                  <p style={{ color:"#fff", fontSize:14, fontWeight:500 }}>{c.name} <span style={{ color:"#888", fontSize:12 }}>{c.symbol}</span></p>
                  {c.holding > 0 && <p style={{ color:"#888", fontSize:12, marginTop:2 }}>{c.holding} {c.symbol}</p>}
                </div>
                <div style={{ textAlign:"right" }}>
                  <p style={{ color:"#fff", fontSize:14 }}>{fmt(c.price)}</p>
                  <ChangePill pct={c.change24h} />
                </div>
              </button>
            ))}
          </ScrollFade>
          {selected && (
            <div style={{ marginTop:24, padding:16, border:"1px solid #1a1a1a", borderRadius:12 }}>
              <p style={{ color:"#fff", fontSize:14, fontWeight:500, marginBottom:8 }}>Trade {selected.name}</p>
              <LiveLineChart coinId={selected.id} coinName={selected.name} initialPrice={selected.price} />
              <label style={{ display:"block", color:"#fff", fontSize:11, fontWeight:600, textTransform:"uppercase", letterSpacing:"0.08em", marginBottom:6 }}>Amount ({selected.symbol})</label>
              <div style={{ display:"flex", alignItems:"center", background:"#111", border:"1px solid #333", borderRadius:8, marginBottom:16, overflow:"hidden" }}>
                <button type="button" onClick={() => setTradeAmt(a => String(Math.max(0, Math.round((parseFloat(a||0) - step)*1e8)/1e8)))}
                  style={{ padding:"12px 16px", color:"#fff", fontSize:18, background:"none", border:"none", cursor:"pointer" }}>-</button>
                <SmoothInput wrapperClassName="flex-1 border-none rounded-none" className="bg-transparent text-center py-3" type="number" placeholder="0.001" min="0.000001" step="any" value={tradeAmt} onChange={e => setTradeAmt(e.target.value)} />
                <button type="button" onClick={() => setTradeAmt(a => String(Math.round((parseFloat(a||0) + step)*1e8)/1e8))}
                  style={{ padding:"12px 16px", color:"#fff", fontSize:18, background:"none", border:"none", cursor:"pointer" }}>+</button>
              </div>
              {tradeAmt && <p style={{ color:"#888", fontSize:12, marginBottom:16 }}>approx. {fmt(parseFloat(tradeAmt||0)*selected.price)}</p>}
              <div style={{ display:"flex", gap:8 }}>
                <button onClick={() => doTrade("buy")} style={{ flex:1, background:"#fff", color:"#000", fontSize:14, fontWeight:500, padding:"10px", borderRadius:8, border:"none", cursor:"pointer" }}>Buy</button>
                <button onClick={() => doTrade("sell")} style={{ flex:1, background:"transparent", color:"#fff", fontSize:14, fontWeight:500, padding:"10px", borderRadius:8, border:"1px solid #333", cursor:"pointer" }}>Sell</button>
              </div>
              {tradeMsg.text && <p style={{ fontSize:12, marginTop:12, color: tradeMsg.type==="success" ? "#4ade80" : "#ef4444" }}>{tradeMsg.text}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  )

  return (
    <div style={{ background:"#111", minHeight:"100vh", display:"flex", flexDirection:"column" }}>
      {/* Toolbar */}
      <div style={{ background:"#0a0a0a", borderBottom:"1px solid #1a1a1a", padding:"8px 16px", display:"flex", alignItems:"center", gap:8, flexWrap:"wrap", flexShrink:0 }}>
        {[["phone","?? Phone"],["macos","?? macOS"],["web","?? Web"]].map(([m,l]) => (
          <button key={m} onClick={() => setViewMode(m)} style={{ padding:"4px 14px", borderRadius:20, border:"none", cursor:"pointer", fontSize:12, fontWeight:500, background: viewMode===m ? "#fff" : "#1a1a1a", color: viewMode===m ? "#000" : "#888", transition:"all 0.15s" }}>{l}</button>
        ))}
        {viewMode==="phone" && <span style={{ marginLeft:8, display:"flex", gap:4 }}>
          {[["ios","iOS"],["android","Android"]].map(([o,l]) => (
            <button key={o} onClick={() => setPhoneOs(o)} style={{ padding:"3px 10px", borderRadius:20, border:"1px solid", cursor:"pointer", fontSize:11, fontWeight:500, borderColor: phoneOs===o ? "#fff" : "#333", background: phoneOs===o ? "#fff" : "transparent", color: phoneOs===o ? "#000" : "#aaa", transition:"all 0.15s" }}>{l}</button>
          ))}
        </span>}
      </div>

      {/* Phone frame */}
      {viewMode === "phone" && (
        <div style={{ flex:1, display:"flex", justifyContent:"center", alignItems:"flex-start", padding:"24px", overflowY:"auto", background:"#111" }}>
          <div style={{ width:390, minHeight:844, background:"#000", borderRadius: phoneOs==="ios" ? 44 : 24, border:"1px solid #2a2a2a", boxShadow:"0 0 60px rgba(0,0,0,0.6)", overflowX:"hidden", display:"flex", flexDirection:"column" }}>
            <div style={{ flex:1 }}>{tabContent}</div>
            <BottomTabBar tab={tab} setTab={setTab} />
          </div>
        </div>
      )}

      {/* macOS frame */}
      {viewMode === "macos" && (
        <div style={{ flex:1, display:"flex", justifyContent:"center", alignItems:"flex-start", padding:"24px", overflowY:"auto", background:"#111" }}>
          <div style={{ width:"100%", maxWidth:1280, background:"#000", borderRadius:12, border:"1px solid #2a2a2a", boxShadow:"0 0 80px rgba(0,0,0,0.6)", overflow:"hidden", display:"flex", flexDirection:"column" }}>
            <div style={{ background:"#0a0a0a", borderBottom:"1px solid #1a1a1a", padding:"10px 16px", display:"flex", gap:6, alignItems:"center", flexShrink:0 }}>
              <div style={{ width:12,height:12,borderRadius:"50%",background:"#ff5f57" }}/>
              <div style={{ width:12,height:12,borderRadius:"50%",background:"#ffbd2e" }}/>
              <div style={{ width:12,height:12,borderRadius:"50%",background:"#28c840" }}/>
              <span style={{ color:"#555", fontSize:12, marginLeft:12 }}>eurex � banking</span>
            </div>
            <div style={{ display:"flex", flex:1, overflow:"hidden" }}>
              <SidebarNav tab={tab} setTab={setTab} name={name} onLogout={onLogout} />
              <div style={{ flex:1, overflowY:"auto" }}>{tabContent}</div>
            </div>
          </div>
        </div>
      )}

      {/* Web / responsive frame */}
      {viewMode === "web" && (
        <div style={{ flex:1, display:"flex", background:"#000", overflow:"hidden" }}>
          <SidebarNav tab={tab} setTab={setTab} name={name} onLogout={onLogout} />
          <div style={{ flex:1, overflowY:"auto" }}>{tabContent}</div>
        </div>
      )}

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




