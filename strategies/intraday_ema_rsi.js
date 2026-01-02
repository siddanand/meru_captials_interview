import { stockSelection } from "../helpers/stock_selection.js";
import { plAnalysis } from "../helpers/pl_analysis.js";

// let data = await stockSelection("dataNSE_20250801");

function longEntry(symbolData, i) {
  const { tf10, ema3_10, ema10_10, rsi14_10, ema50_60 } = symbolData;

  const hourIndex = Math.floor(i / 6);

  return (
    ema3_10[i] > ema10_10[i] &&
    rsi14_10[i] > 60 &&
    tf10[i].close > ema50_60[hourIndex]
  );
}

function meanReversionLong(symbolData, i) {
  const { tf10, ema3_10, ema10_10, rsi14_10, ema50_60 } = symbolData;
  const h = Math.floor(i / 6);

  return (
    ema3_10[i] < ema10_10[i] && rsi14_10[i] < 30 && tf10[i].close < ema50_60[h]
  );
}

function calcQty(capital, entry) {
  const riskCapital = (capital / 10) * 0.005;
  const riskPerShare = entry * 0.005;
  // console.log(riskCapital);
  //   console.log(entry);
  //   console.log(riskPerShare);
  return Math.floor(riskCapital / riskPerShare);
}

function getMRentry(data, i) {
  const end = data.tf10[i].time;
  const start = end - 5 * 60 * 1000;

  const last5 = data.oneMin.filter(
    (c) =>
      new Date(c.time).getTime() >= start && new Date(c.time).getTime() <= end
  );

  return last5.reduce((s, c) => s + c.low, 0) / last5.length;

  //   return Math.min(...last5.map((c) => c.low));
}
function openMRtrade(data, i, capital, symbol) {
  const entry = getMRentry(data, i);

  return {
    symbol,
    entry,
    qty: calcQty(capital, entry),
    stop: entry * 0.995,
    target: entry * 1.02,
    highest: entry,
    trailing: null,
    open: true,
    type: "MEAN_REVERSION",
  };
}
function openTrade(candle, capital, symbol) {
  const entry = candle.high;

  return {
    symbol,
    entry,
    entryTime: new Date(candle.time).toLocaleString("en-IN"),
    qty: calcQty(capital, entry),
    stop: entry * 0.995,
    target: entry * 1.02,
    highest: entry,
    trailing: null,
    open: true,
  };
}

function updateTrailing(trade, candle) {
  trade.highest = Math.max(trade.highest, candle.high);

  if (trade.highest >= trade.entry * 1.005) {
    trade.trailing = trade.highest * (1 - 0.0075);
  }
}

function checkExit(trade, candle) {
  const stop = trade.trailing ?? trade.stop;
  if (candle.low <= stop) return { exit: stop, reason: "SL" };
  if (candle.high >= trade.target)
    return { exit: trade.target, reason: "TARGET" };

  return null;
}

function runPortfolio(marketData, startingCapital) {
  let capital = startingCapital;
  const trades = [];
  const openTrades = {};
  const tradedToday = {};

  const symbols = Object.keys(marketData);
  const bars = marketData[symbols[0]].tf10.length; // all aligned

  const WARMUP = 14;

  for (const symbol of symbols) {
    tradedToday[symbol] = false;
    for (let i = WARMUP; i < bars; i++) {
      const data = marketData[symbol];
      const candle = data.tf10[i];

      if (openTrades[symbol]) {
        const trade = openTrades[symbol];
        updateTrailing(trade, candle);
        const exit = checkExit(trade, candle);

        if (exit) {
          trade.exit = exit.exit;
          trade.exitTime = new Date(candle.time).toLocaleString("en-IN");
          trade.pnl = (exit.exit - trade.entry) * trade.qty;
          trade.reason = exit.reason;

          capital += trade.pnl;
          trades.push(trade);
          delete openTrades[symbol];
        }
      }
      if (!openTrades[symbol] && !tradedToday[symbol]) {
        if (longEntry(data, i)) {
          openTrades[symbol] = openTrade(candle, capital, symbol);
          tradedToday[symbol] = true;
        } else if (meanReversionLong(data, i)) {
          openTrades[symbol] = openMRtrade(data, i, capital, symbol);
          tradedToday[symbol] = true;
        }
      }
    }
  }

  return { trades, capital };
}

// let data = await stockSelection("dataNSE_20250801");

// let pl = runPortfolio(data, 1000000);
// console.log(pl);

let capital = 1000000;
let allTrades = [];

for (let day = 1; day <= 31; day++) {
  const date = `202508${String(day).padStart(2, "0")}`;
  const file = `dataNSE_${date}`;

  try {
    const data = await stockSelection(file);
    if (!data) continue;
    const result = runPortfolio(data, capital);

    capital = result.capital;
    allTrades.push(...result.trades);

    console.log(date, "Capital:", capital.toFixed(0));
  } catch (e) {
    // file not present → skip day
    continue;
  }
}
let analysis = plAnalysis(allTrades, 1000000, capital);
allTrades.map((item) => {
  console.log(item);
});
console.log(analysis);
