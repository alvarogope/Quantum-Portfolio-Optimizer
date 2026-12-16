import logging
from typing import List, Optional

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from qiskit.circuit.library import QAOAAnsatz
from qiskit_optimization.converters import QuadraticProgramToQubo

from stock_data import fetch_stock_data, get_sample_stocks
from optimizer import QuantumPortfolioOptimizer

logger = logging.getLogger(__name__)

app = FastAPI(title="Quantum Portfolio Optimizer")

# CORS must be first
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class OptimizeRequest(BaseModel):
    symbols: List[str]
    risk_factor: float = 0.5
    # How many assets QAOA should select; defaults to half (rounded up)
    num_assets: Optional[int] = None


@app.get("/")
def root():
    return {"status": "Quantum Portfolio Optimizer API running"}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/stocks")
def stocks():
    return {"stocks": get_sample_stocks()}


@app.post("/optimize")
def optimize(request: OptimizeRequest):
    # Normalize tickers and drop duplicates (duplicate variable names crash the QUBO)
    symbols = list(dict.fromkeys(s.strip().upper() for s in request.symbols if s.strip()))

    if len(symbols) < 2:
        raise HTTPException(status_code=400, detail="Select at least 2 stocks")

    if len(symbols) > 9:
        raise HTTPException(status_code=400, detail="Maximum 9 stocks (qubit limit)")

    if not 0.0 <= request.risk_factor <= 1.0:
        raise HTTPException(status_code=400, detail="risk_factor must be between 0 and 1")

    if request.num_assets is not None and not 1 <= request.num_assets <= len(symbols):
        raise HTTPException(status_code=400, detail=f"num_assets must be between 1 and {len(symbols)}")

    data = fetch_stock_data(symbols)

    if not data["success"]:
        raise HTTPException(status_code=500, detail=data.get("error", "Failed to fetch stock data"))

    opt = QuantumPortfolioOptimizer(
        returns=np.array(data["expected_returns"]),
        covariance=np.array(data["covariance"]),
        symbols=symbols,
        num_assets=request.num_assets,
        risk_factor=request.risk_factor
    )

    result = opt.optimize()

    # Draw the QAOA ansatz for the actual portfolio problem
    try:
        qubo = QuadraticProgramToQubo().convert(opt.build_qubo())
        operator, _ = qubo.to_ising()
        circuit = QAOAAnsatz(operator, reps=opt.qaoa_reps)
        circuit_drawing = circuit.decompose().draw(output="text").single_string()
    except Exception:
        logger.exception("Failed to draw QAOA circuit")
        circuit_drawing = None

    return {
        "allocations": result.allocations,
        "expected_return": result.expected_return,
        "risk": result.risk,
        "energy": result.energy,
        "sharpe_ratio": result.sharpe_ratio,
        "current_prices": data["current_prices"],
        "circuit": circuit_drawing,
    }
