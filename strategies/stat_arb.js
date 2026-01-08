import { getTwoStocks } from "../helpers/get_two_stocks.js";

const CONFIG = {
  stockA: "IOC",
  stockB: "PETRONET",
  BETA_WINDOW: 300,
  SPREAD_WINDOW: 30,
  Z_ENTER: 2.0,
  Z_EXIT: 0.5,
  Z_STOP: 3.0,
  MAX_HOLD: 5,
  CAPITAL: 100000,
};

// Math Operations

function mean(arr) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function variance(arr) {
  const m = mean(arr);
  return mean(arr.map((x) => (x - m) ** 2));
}

function std(arr) {
  return Math.sqrt(variance(arr));
}

function covariance(a, b) {
  const ma = mean(a),
    mb = mean(b);
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += (a[i] - ma) * (b[i] - mb);
  }
  return sum / a.length;
}

function alignData(A, B) {
  const mapB = new Map(B.map((x) => [x.time, x]));
  return A.filter((a) => mapB.has(a.time)).map((a) => ({
    time: a.time,
    A: a.close,
    B: mapB.get(a.time).close,
  }));
}

function createEngine() {
  return {
    A: [],
    B: [],
    spreads: [],
    equity: CONFIG.CAPITAL,
    position: null,
    tradeLog: [],
    equityCurve: [],
  };
}

function calcBeta(A, B) {
  return covariance(A, B) / variance(B);
}

function calcZ(spreads) {
  const w = spreads.slice(-CONFIG.SPREAD_WINDOW);
  return (w[w.length - 1] - mean(w)) / std(w);
}

function openPosition(state, type, A, B, beta, z, time) {
  state.position = {
    type,
    entryA: A,
    entryB: B,
    beta,
    zEntry: z,
    timeEntry: time,
    hold: 0,
  };
}

function closePosition(state, A, B, z, time) {
  const p = state.position;

  const dA = A - p.entryA;
  const dB = B - p.entryB;

  let pnl;

  if (p.type === "LONG_A_SHORT_B") {
    pnl = dA - dB * p.beta;
  } else {
    pnl = -dA + dB * p.beta;
  }

  state.equity += pnl;

  state.tradeLog.push({
    entryTime: p.timeEntry,
    exitTime: time,
    zEntry: p.zEntry,
    zExit: z,
    pnl,
  });

  state.position = null;
}

function update(state, priceA, priceB, time) {
  state.A.push(priceA);
  state.B.push(priceB);

  if (state.A.length < CONFIG.BETA_WINDOW) return;

  const beta = calcBeta(
    state.A.slice(-CONFIG.BETA_WINDOW),
    state.B.slice(-CONFIG.BETA_WINDOW)
  );

  //   console.log(beta);
  const spread = priceA - beta * priceB;
  state.spreads.push(spread);

  //   console.log(spread);

  if (state.spreads.length < CONFIG.SPREAD_WINDOW) return;

  const z = calcZ(state.spreads);
  //   console.log(z);

  // Entry
  if (!state.position) {
    if (z > CONFIG.Z_ENTER) {
      openPosition(state, "SHORT_A_LONG_B", priceA, priceB, beta, z, time);
    } else if (z < -CONFIG.Z_ENTER) {
      openPosition(state, "LONG_A_SHORT_B", priceA, priceB, beta, z, time);
    }
  }

  // Exit
  else {
    state.position.hold++;

    if (
      Math.abs(z) < CONFIG.Z_EXIT ||
      Math.abs(z) > CONFIG.Z_STOP ||
      state.position.hold >= CONFIG.MAX_HOLD
    ) {
      closePosition(state, priceA, priceB, z, time);
    }
  }

  state.equityCurve.push(state.equity);
}
// Analysis

function runPairsTrading(A_data, B_data) {
  const aligned = alignData(A_data, B_data);
  //   console.log(aligned);
  const state = createEngine();

  for (let bar of aligned) {
    update(state, bar.A, bar.B, bar.time);
  }

  return state;
}

function summary(allTrades) {
  let trades = allTrades;
  const wins = trades.filter((t) => t.pnl > 0).length;

  let peak = CONFIG.CAPITAL;
  let equity = CONFIG.CAPITAL;
  let maxDD = 0;

  for (let t of trades) {
    equity += t.pnl;
    peak = Math.max(peak, equity);
    maxDD = Math.max(maxDD, peak - equity);
  }

  return {
    totalPnL: equity - CONFIG.CAPITAL,
    trades: trades.length,
    winRate: wins / trades.length,
    maxDrawdown: maxDD,
  };
}

let allTrades = [];

for (let day = 1; day <= 31; day++) {
  const date = `202508${String(day).padStart(2, "0")}`;
  const file = `dataNSE_${date}`;
  try {
    const { stockA_data, stockB_data } = await getTwoStocks(
      CONFIG.stockA,
      CONFIG.stockB,
      file
    );
    const result = runPairsTrading(stockA_data, stockB_data);
    // let a = ;
    // console.log(result.tradeLog);

    allTrades.push(...result.tradeLog);
    // console.log(allTrades);
  } catch (e) {
    continue;
  }
}
allTrades.map((item) => {
  console.log(item);
});
let pnl = summary(allTrades);
console.log(pnl);
