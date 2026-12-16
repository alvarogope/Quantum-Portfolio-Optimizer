import { useEffect, useRef, useState } from 'react'
import axios from 'axios'

const API_URL = import.meta.env.VITE_API_URL ?? 'https://quantum-portfolio-optimizer-mu.vercel.app'

const MIN_ASSETS = 2
const MAX_ASSETS = 9
const MAX_AMOUNT_DIGITS = 7

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 })
const pct = v => `${(v * 100).toFixed(1)}%`
const signedPct = v => `${v > 0 ? '+' : ''}${pct(v)}`

const riskLabel = r => (r < 0.3 ? 'Conservative' : r > 0.7 ? 'Aggressive' : 'Balanced')
// The amount is applied client-side, so only API inputs make a result stale
const runKey = (symbols, risk) => `${[...symbols].sort().join(',')}|${risk}`

function Window({ title, aside, className = '', children }) {
  return (
    <div className={`bevel-out p-[3px] ${className}`}>
      <div className="titlebar flex items-center justify-between">
        <span>{title}</span>
        {aside}
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

function Metric({ label, value, hint }) {
  return (
    <div className="bevel-in px-3 py-2" title={hint}>
      <dt className="text-[11px] text-dim cursor-help">{label}</dt>
      <dd className="font-pixel text-2xl font-semibold tabular-nums leading-tight">{value}</dd>
    </div>
  )
}

function Progress() {
  return (
    <div className="bevel-in h-5 p-[2px] overflow-hidden" role="progressbar" aria-label="Running Quantum Optimization">
      <div className="marquee blocks h-full w-1/4" />
    </div>
  )
}

export default function App() {
  const [stocks, setStocks] = useState(null) // null = loading, [] = failed
  const [stocksAttempt, setStocksAttempt] = useState(0)
  const [selected, setSelected] = useState([])
  const [risk, setRisk] = useState(0.5)
  const [amount, setAmount] = useState('') // digits only
  const [result, setResult] = useState(null)
  const [lastRun, setLastRun] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const abortRef = useRef(null)
  const formRef = useRef(null)

  const amountValue = Number(amount) || 0
  const atMax = selected.length >= MAX_ASSETS
  const missing =
    selected.length < MIN_ASSETS
      ? 'Select at least 2 stocks to optimize'
      : amountValue <= 0
        ? 'Enter an investment amount'
        : null
  const canSubmit = !missing && !loading
  const isStale = result && lastRun && lastRun.key !== runKey(selected, risk)

  // The backend's /stocks endpoint is the single source of truth for the stock list
  useEffect(() => {
    const controller = new AbortController()
    axios
      .get(`${API_URL}/stocks`, { signal: controller.signal })
      .then(({ data }) => setStocks(data.stocks))
      .catch(err => {
        if (!axios.isCancel(err)) setStocks([])
      })
    return () => controller.abort()
  }, [stocksAttempt])

  const retryStocks = () => {
    setStocks(null)
    setStocksAttempt(n => n + 1)
  }

  // Enter anywhere (except on a control that handles Enter itself) runs the optimization
  useEffect(() => {
    const onKey = e => {
      if (e.key !== 'Enter' || e.target.closest?.('button, input, a, summary, textarea')) return
      formRef.current?.requestSubmit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toggleStock = symbol =>
    setSelected(prev =>
      prev.includes(symbol)
        ? prev.filter(s => s !== symbol)
        : prev.length >= MAX_ASSETS ? prev : [...prev, symbol],
    )

  const onSubmit = async e => {
    e.preventDefault()
    if (!canSubmit) return

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLoading(true)
    setError(null)
    try {
      const { data } = await axios.post(
        `${API_URL}/optimize`,
        { symbols: selected, risk_factor: risk },
        { signal: controller.signal },
      )
      setResult(data)
      setLastRun({ key: runKey(selected, risk), qubits: selected.length })
    } catch (err) {
      if (axios.isCancel(err)) return
      setError(err.response?.data?.detail || 'Optimization failed')
    } finally {
      if (abortRef.current === controller) setLoading(false)
    }
  }

  const allocations = result
    ? Object.entries(result.allocations).filter(([, w]) => w > 0).sort(([, a], [, b]) => b - a)
    : []


  return (
    <div className="min-h-screen flex flex-col">
      <header className="titlebar !py-2 !px-0">
        <div className="mx-auto max-w-5xl px-4 flex items-center justify-between">
          <span className="text-base">Quantum Portfolio</span>
          <span className="hidden sm:flex gap-3 text-xs opacity-60 font-normal">
            <span>QAOA</span>
            <span>Qiskit</span>
          </span>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-10 md:py-14">
        <div className="mb-10">
          <h1 className="font-pixel text-4xl md:text-5xl font-bold tracking-tight">Quantum Portfolio Optimizer</h1>
          <p className="mt-3 text-dim max-w-xl">
            Leverage quantum computing to find optimal asset allocation using QAOA algorithm
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
          <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-6">
            <fieldset className="groupbox">
              <legend title="Select 2-9 assets for optimization">Select Assets</legend>
              <div className="flex justify-end -mt-1 mb-3 text-xs text-dim tabular-nums">
                {selected.length} of {MAX_ASSETS}
              </div>
              {stocks === null && <p className="text-xs text-dim">Loading stocks...</p>}
              {stocks?.length === 0 && (
                <p role="alert" className="text-xs text-accent">
                  Could not load the stock list.{' '}
                  <button type="button" onClick={retryStocks} className="underline">Retry</button>
                </p>
              )}
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {stocks?.map(({ symbol, name }) => {
                  const on = selected.includes(symbol)
                  return (
                    <button
                      key={symbol}
                      type="button"
                      aria-pressed={on}
                      disabled={!on && atMax}
                      onClick={() => toggleStock(symbol)}
                      title={name}
                      className="btn h-12 px-2 text-left"
                    >
                      <span className="block">
                        <span className="flex items-center gap-1.5 text-sm">
                          {on && <span aria-hidden="true" className="size-1.5 bg-accent" />}
                          {symbol}
                        </span>
                        <span className="block font-sans font-normal text-[11px] text-dim truncate">{name}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              {atMax && <p className="mt-3 text-xs text-dim">Maximum 9 stocks allowed</p>}
            </fieldset>

            <fieldset className="groupbox">
              <legend title="Higher risk = potential for higher returns">Risk Level</legend>
              <div className="flex justify-end -mt-1 mb-1 font-pixel font-semibold">{riskLabel(risk)}</div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={risk}
                onChange={e => setRisk(parseFloat(e.target.value))}
                aria-label="Risk Level"
                aria-valuetext={riskLabel(risk)}
                className="trackbar"
              />
              <div className="mt-1 flex justify-between text-xs text-dim">
                <span>Low Risk</span>
                <span>High Risk</span>
              </div>
            </fieldset>

            <fieldset className="groupbox">
              <legend>Investment Amount</legend>
              <div className="bevel-in flex items-center h-9 px-2">
                <span className="text-dim mr-1.5">£</span>
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  aria-label="Investment Amount"
                  placeholder="e.g. 10000"
                  value={amount ? Number(amount).toLocaleString('en-GB') : ''}
                  onChange={e => setAmount(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_AMOUNT_DIGITS))}
                  className="flex-1 bg-transparent outline-none tabular-nums text-right placeholder:text-dim"
                />
              </div>
            </fieldset>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <button type="submit" disabled={!canSubmit} className="btn h-11 px-6 text-base">
                <span>{loading ? 'Running Quantum Optimization...' : 'Run Optimization'}</span>
              </button>
              {missing && <span className="text-xs text-dim">{missing}</span>}
            </div>
            {error && <p role="alert" className="text-sm text-accent">{error}</p>}
          </form>

          <aside aria-live="polite" aria-busy={loading} className="lg:sticky lg:top-6 self-start">
            <Window
              title="Results"
              aside={result && !loading && (
                <span className="text-xs font-normal opacity-70">{isStale ? 'Inputs changed' : 'Optimized'}</span>
              )}
            >
              {loading ? (
                <div className="py-16 space-y-3">
                  <p className="text-center text-dim">Running Quantum Optimization...</p>
                  <Progress />
                </div>
              ) : result ? (
                <div className={`space-y-4 ${isStale ? 'opacity-50' : ''}`}>
                  <dl className="grid grid-cols-2 gap-2">
                    <Metric label="Expected Return" value={signedPct(result.expected_return)} hint="Projected annual return based on historical data" />
                    <Metric label="Volatility" value={pct(result.risk)} hint="Standard deviation of returns (risk measure)" />
                    <Metric label="Sharpe Ratio" value={result.sharpe_ratio.toFixed(2)} hint="Risk-adjusted return (higher is better)" />
                    <Metric label="QAOA Energy" value={result.energy.toFixed(2)} hint="Value of the QUBO objective for the selected assets. Lower is better, but only comparable between runs with the same stocks and risk level" />
                  </dl>

                  <div className="bevel-in">
                    <table className="w-full text-xs">
                      <thead>
                        <tr>
                          {['Asset', 'Weight', 'Amount'].map((h, i) => (
                            <th key={h} className={`bevel-out font-normal px-2 py-1 ${i ? 'text-right' : 'text-left'}`}>{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {allocations.map(([symbol, w]) => (
                          <tr key={symbol}>
                            <td className="px-2 pt-1.5 pb-1 font-pixel font-semibold text-sm">
                              {symbol}
                              <div className="h-1 mt-1 bg-shade">
                                <div className="h-full bg-accent" style={{ width: `${w * 100}%` }} />
                              </div>
                            </td>
                            <td className="px-2 text-right tabular-nums">{pct(w)}</td>
                            <td className="px-2 text-right tabular-nums text-dim">{amountValue ? gbp.format(amountValue * w) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {result.circuit && (
                    <details>
                      <summary className="cursor-pointer text-xs text-dim">
                        QAOA Circuit · {lastRun.qubits} qubits
                      </summary>
                      <pre className="bevel-in mt-2 p-2 text-[11px] leading-tight font-mono overflow-x-auto">{result.circuit}</pre>
                    </details>
                  )}
                </div>
              ) : (
                <div className="bevel-in h-56 flex flex-col items-center justify-center text-center">
                  <p className="text-dim">Run optimization to see results</p>
                  <p className="mt-1 text-[11px] text-dim opacity-70">Press Enter or click button</p>
                </div>
              )}
            </Window>
          </aside>
        </div>

        <Window title="How it works" className="mt-14">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              ['1. The Problem', 'Portfolio optimization is about distributing money across assets to maximize returns while minimizing risk. Choosing which subset of n stocks to hold has 2ⁿ possibilities, a number that grows exponentially as more stocks are added.'],
              ['2. The Quantum Approach', 'Each stock becomes a qubit (hold or skip), and the risk-return trade-off is encoded as an energy function. QAOA (Quantum Approximate Optimization Algorithm) prepares a superposition over all selections and tunes the circuit so that low-energy, good portfolios become the most likely measurement. It is a heuristic, so it finds good answers but does not guarantee the best one.'],
              ['3. Hybrid Solution', 'This app uses a hybrid approach: QAOA selects which assets to include, then classical optimization (scipy) determines the exact allocation percentages. Real stock data is fetched live from Yahoo Finance. The circuit runs on a simulator rather than real quantum hardware.'],
            ].map(([title, body]) => (
              <div key={title}>
                <h3 className="font-pixel font-semibold text-base">{title}</h3>
                <p className="mt-1.5 text-dim leading-relaxed">{body}</p>
              </div>
            ))}
          </div>
          <dl className="mt-6 pt-5 border-t border-shade grid gap-4 grid-cols-2 md:grid-cols-4 text-xs">
            {[
              ['Expected Return', 'Projected annual gain based on historical performance'],
              ['Volatility', 'Risk measure: How much returns fluctuate'],
              ['Sharpe Ratio', 'Risk adjusted return. Higher is better (above 1 is good)'],
              ['QAOA Energy', 'Objective value of the chosen selection. Lower is better for the same inputs'],
            ].map(([term, def]) => (
              <div key={term}>
                <dt className="font-pixel font-semibold text-sm">{term}</dt>
                <dd className="mt-0.5 text-dim">{def}</dd>
              </div>
            ))}
          </dl>
        </Window>
      </main>
    </div>
  )
}
