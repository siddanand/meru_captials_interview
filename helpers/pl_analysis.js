function buildEquityCurve(trades, startingCapital) {
  let equity = startingCapital;
  const curve = [];

  for (const t of trades) {
    equity += t.pnl;
    curve.push({
      time: t.exitTime,
      equity,
    });
  }
  return curve;
}

function maxDrawdown(equityCurve) {
  let peak = equityCurve[0].equity;
  let maxDD = 0;

  for (const p of equityCurve) {
    peak = Math.max(peak, p.equity);
    const dd = (peak - p.equity) / peak;
    maxDD = Math.max(maxDD, dd);
  }
  return maxDD * 100; // %
}

function winRate(trades) {
  const wins = trades.filter((t) => t.pnl > 0).length;
  return (wins / trades.length) * 100;
}

function tradeReturns(trades, capital) {
  return trades.map((t) => t.pnl / capital);
}

function sharpeRatio(returns) {
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;

  const std = Math.sqrt(
    returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length
  );

  return (mean / std) * Math.sqrt(252); // daily-equivalent
}

function totalReturn(startCapital, endCapital) {
  return ((endCapital - startCapital) / startCapital) * 100;
}

export function plAnalysis(trades, startingCapital, endingCapital) {
  const curve = buildEquityCurve(trades, startingCapital);
  const returns = tradeReturns(trades, startingCapital);

  return {
    totalReturnPct: totalReturn(startingCapital, endingCapital),
    maxDrawdownPct: maxDrawdown(curve),
    winRatePct: winRate(trades),
    sharpe: sharpeRatio(returns),
    trades: trades.length,
  };
}
