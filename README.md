# Quantum Portfolio Optimizer

![Qiskit](https://img.shields.io/badge/Qiskit-6929C4?style=flat&logo=qiskit&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=61DAFB)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat&logo=vite&logoColor=white)

## Live Demo: 
**https://quantum-portfolio-optimizer-o3hq.vercel.app**

---

A full-stack Quantum Portfolio Optimizer that uses the Quantum Approximate Optimization Algorithm (QAOA) to solve asset allocation as a QUBO problem. Users select stocks, adjust risk tolerance, and the app returns optimal allocation percentages with expected return, volatility, and Sharpe ratio.

The approach is hybrid quantum-classical: QAOA determines which stocks to include, and scipy mean-variance optimization determines how much to allocate to each.

---

## Preview

![Quantum Portfolio Optimizer](https://github.com/alvarogope/Quantum-Portfolio-Optimizer/blob/master/assets/Preview.png)

---

## Features

-  **QAOA Stock Selection** - Quantum circuit determines optimal stock inclusion via QUBO encoding
-  **Classical Weight Optimization** - scipy mean-variance optimization allocates capital across selected stocks
-  **Real-Time Stock Data** - Live price and returns data from Yahoo Finance via yfinance
-  **Risk Tolerance Slider** - Conservative, Balanced, and Aggressive profiles
-  **GBP Allocation** - Investment amount input with per-stock GBP breakdown
-  **Portfolio Metrics** - Expected Return, Volatility, Sharpe Ratio, and QAOA Energy
-  **Circuit Visualization** - View the actual QAOA quantum circuit used for optimization
-  **Mobile Responsive** - Retro desktop-style UI that works across screen sizes
-  **Keyboard Shortcut** - Press Enter to run optimization
-  **Metric Tooltips** - Inline explanations for each financial metric

---

## Architecture

```
┌─────────────────────┐         ┌──────────────────────────┐
│   React (Vite)      │ ──────▶ │   FastAPI (Python)       │
│   Tailwind CSS      │         │   Uvicorn ASGI server    │
│   axios             │         │   /optimize, /stocks     │
└─────────────────────┘         └──────────┬───────────────┘
                                            │
                          ┌─────────────────┴──────────────────┐
                          ▼                                     ▼
                  Qiskit QAOA Solver                       yfinance
              (quantum stock selection)            (real-time stock data)
                          │
                          ▼
                  scipy Optimizer
              (classical weight allocation)
```

**Hybrid quantum-classical flow:**

1. QAOA selects which stocks to include by approximately solving a QUBO problem
2. scipy mean-variance optimization determines the exact allocation weight for each selected stock, using the same objective over continuous weights

---

## How QAOA Works

Each stock is encoded as a binary variable xᵢ, one qubit per stock (include or exclude). With risk factor `r` (the UI slider, 0 to 1), the QUBO minimises:

```
r · λ · xᵀΣx  −  (1 − r) · μᵀx  +  P · (Σxᵢ − k)²
```

- **μ, Σ:** annualised expected returns and covariance from one year of daily prices
- **λ = 8:** risk-aversion scale. Variances (~0.02–0.15) are much smaller than returns (~0.1–0.5), so without it the slider would barely change the result
- **Budget constraint:** select exactly `k` stocks, half of those chosen (rounded up) by default. The penalty `P` scales with the objective so the constraint always wins

```
|0⟩ ──[H]──[Cost U(γ,C)]──[Mixer U(β,B)]──[Measure]──
|0⟩ ──[H]──[Cost U(γ,C)]──[Mixer U(β,B)]──[Measure]──
...
       └── COBYLA tunes γ, β ──┘
```

The circuit (one QAOA layer) starts in a superposition of all 2ⁿ possible selections. The cost and mixer layers are tuned so that low-energy, high-quality selections become the most likely measurement outcomes. QAOA is a heuristic: it usually finds a good selection but does not guarantee the optimum.

| Step | Operation | Description |
|---|---|---|
| 1 | **Hadamard (H)** | Superposition of all possible stock combinations |
| 2 | **Cost Layer U(γ,C)** | Encodes portfolio risk and return as phase rotations |
| 3 | **Mixer Layer U(β,B)** | Explores the solution space |
| 4 | **COBYLA Optimizer** | Classical tuning of γ, β parameters (up to 100 iterations) |
| 5 | **Measurement** | Samples a likely low-energy stock selection |
| 6 | **scipy** | Allocates weights across selected stocks |

> **Limit:** Maximum 9 stocks (9 qubits). The circuit runs on a statevector simulator, and every COBYLA iteration re-simulates it, so runtime grows quickly with qubit count. 9 qubits keeps a request within serverless time limits.

---

## Project Structure

```
quantum-portfolio-optimizer/
├── backend/
│   ├── server.py       # FastAPI app, CORS config, /optimize endpoint
│   ├── optimizer.py    # QuantumPortfolioOptimizer class, QUBO builder, QAOA + scipy
│   ├── stock_data.py   # yfinance integration, returns/covariance, stock list
│   ├── pyproject.toml  # Python dependencies (managed by uv)
│   ├── requirements.txt # Dependencies for the Vercel deployment
│   └── vercel.json     # Vercel serverless config
└── frontend/
    ├── src/
    │   ├── App.jsx     # Main React component
    │   └── index.css   # Tailwind CSS and UI styles
    ├── vite.config.js  # Vite config
    └── package.json    # npm dependencies
```

---

## Getting Started

### Prerequisites

- Python 3.14+
- Node.js 18+
- [uv](https://github.com/astral-sh/uv) for Python package management

### Backend

```bash
cd backend
uv run uvicorn server:app --reload
```

API available at `http://localhost:8000`

### Frontend

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1
```

App available at `http://localhost:5173`

By default the frontend calls the hosted backend. To use your local one, create `frontend/.env.local` with:

```
VITE_API_URL=http://localhost:8000
```

---

## API

| Method | Endpoint | Description |
|---|---|---|
| POST | `/optimize` | Run QAOA optimization for selected stocks and risk factor |
| GET | `/stocks` | List of stocks offered in the UI |
| GET | `/health` | Health check |

**`POST /optimize` request body:**
```json
{
  "symbols": ["AAPL", "MSFT", "GOOGL", "JPM"],
  "risk_factor": 0.5,
  "num_assets": 2
}
```

| Field | Type | Description |
|---|---|---|
| `symbols` | string[] | 2–9 tickers. Trimmed, uppercased and de-duplicated |
| `risk_factor` | float | 0 (maximise return) to 1 (minimise risk). Default `0.5` |
| `num_assets` | int, optional | How many stocks QAOA selects. Default: half, rounded up |

**Response:**
```json
{
  "allocations": { "AAPL": 0.45, "MSFT": 0.55, "GOOGL": 0.0, "JPM": 0.0 },
  "expected_return": 0.18,
  "risk": 0.12,
  "sharpe_ratio": 1.08,
  "energy": 0.69,
  "current_prices": { "AAPL": 230.1, "MSFT": 410.5, "GOOGL": 170.2, "JPM": 240.8 },
  "circuit": "..."
}
```

`risk` is annualised volatility (standard deviation). `sharpe_ratio` assumes a 5% risk-free rate. `circuit` is a text drawing of the QAOA circuit, or `null` if drawing failed. The investment amount is applied in the frontend and is not sent to the API.

Errors return `{"detail": "<message>"}` with status 400 (invalid input) or 500 (market data unavailable or unknown ticker).

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS, axios |
| Backend | FastAPI, Python 3.14, Uvicorn |
| Quantum | Qiskit, Qiskit-Aer, Qiskit-Algorithms, Qiskit-Optimization |
| Optimization | QAOA (quantum), scipy mean-variance (classical) |
| Market Data | yfinance (Yahoo Finance) |
| Package Management | uv (backend), npm (frontend) |

---

## Available Stocks

| Sector | Tickers |
|---|---|
| Tech Giants | AAPL, MSFT, GOOGL, AMZN, NVDA, META, TSLA |
| Banks & Payments | JPM, GS, MS, BAC, C, HSBC, BCS, V |

The list is served by `GET /stocks` (defined in `backend/stock_data.py`), so editing it there updates the UI. Up to 9 stocks can be selected per run (9 qubits max).

---

## License

MIT License — see [LICENSE](LICENSE) for details.
