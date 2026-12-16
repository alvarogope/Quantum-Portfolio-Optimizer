"""
Fetch real stock data using yfinance
"""

import yfinance as yf
import pandas as pd
from typing import List


def fetch_stock_data(symbols: List[str], period: str = "1y") -> dict:
    """
    Fetch historical stock data and calculate returns + covariance.
    """
    try:
        data = yf.download(symbols, period=period, progress=False)

        if data.empty:
            return {"success": False, "error": "No data returned from Yahoo Finance"}

        close_prices = data["Close"]
        if isinstance(close_prices, pd.Series):
            close_prices = close_prices.to_frame(name=symbols[0])

        # yfinance sorts columns alphabetically; restore the caller's order so
        # returns/covariance line up index-for-index with `symbols`.
        close_prices = close_prices.reindex(columns=symbols)

        invalid = [s for s in symbols if close_prices[s].isna().all()]
        if invalid:
            return {"success": False, "error": f"No price data for: {', '.join(invalid)}"}

        # Calculate daily returns
        daily_returns = close_prices.pct_change(fill_method=None).dropna()

        if daily_returns.empty:
            return {"success": False, "error": "Could not calculate returns"}

        # Annualized expected returns (252 trading days)
        expected_returns = (daily_returns.mean() * 252).tolist()

        # Annualized covariance matrix
        covariance = (daily_returns.cov() * 252).values.tolist()

        # Latest valid price per symbol (the final row can contain NaN, which
        # is not JSON-serializable)
        current_prices = {s: float(close_prices[s].dropna().iloc[-1]) for s in symbols}

        return {
            "symbols": symbols,
            "expected_returns": expected_returns,
            "covariance": covariance,
            "current_prices": current_prices,
            "period": period,
            "data_points": len(daily_returns),
            "success": True
        }

    except Exception as e:
        return {
            "symbols": symbols,
            "success": False,
            "error": str(e)
        }


def get_sample_stocks() -> List[dict]:
    """Return the stocks offered in the UI (single source of truth for the frontend)."""
    return [
        {"symbol": "AAPL", "name": "Apple"},
        {"symbol": "GOOGL", "name": "Alphabet"},
        {"symbol": "MSFT", "name": "Microsoft"},
        {"symbol": "AMZN", "name": "Amazon"},
        {"symbol": "NVDA", "name": "NVIDIA"},
        {"symbol": "META", "name": "Meta"},
        {"symbol": "TSLA", "name": "Tesla"},
        {"symbol": "JPM", "name": "JPMorgan"},
        {"symbol": "GS", "name": "Goldman Sachs"},
        {"symbol": "MS", "name": "Morgan Stanley"},
        {"symbol": "BAC", "name": "Bank of America"},
        {"symbol": "C", "name": "Citigroup"},
        {"symbol": "HSBC", "name": "HSBC"},
        {"symbol": "BCS", "name": "Barclays"},
        {"symbol": "V", "name": "Visa"},
    ]