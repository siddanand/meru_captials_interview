import { readCSV } from "./csv_parser.js";

export async function stockSelection(fileName) {
  const candles = await readCSV(`./db/${fileName}.csv`);
  if (!candles) return false;

  function getFirst10MinCandles(candles) {
    const start = "09:15";
    const end = "09:24";

    return candles.filter((c) => {
      const d = new Date(c.time);
      const hh = d.getHours().toString().padStart(2, "0");
      const mm = d.getMinutes().toString().padStart(2, "0");
      const t = `${hh}:${mm}`;

      return t >= start && t <= end;
    });
  }

  function calculateTurnoverBySymbol(allCandles) {
    const turnover = {};

    for (const c of allCandles) {
      if (!turnover[c.ticker]) turnover[c.ticker] = 0;
      turnover[c.ticker] += c.volume * c.close;
    }

    return turnover;
  }

  function getTop10ByTurnover(turnoverMap) {
    return Object.entries(turnoverMap)
      .sort((a, b) => b[1] - a[1]) // highest turnover first
      .slice(0, 10)
      .map(([symbol, turnover]) => ({ symbol, turnover }));
  }

  function selectUniverseAt925(allCandles) {
    const first10 = getFirst10MinCandles(allCandles);
    const turnover = calculateTurnoverBySymbol(first10);
    return getTop10ByTurnover(turnover);
  }
  function parseTime(s) {
    // "2025-08-01 09:15:00"
    const [d, t] = s.split(" ");
    const [Y, M, D] = d.split("-").map(Number);
    const [h, m, sec] = t.split(":").map(Number);

    return new Date(Y, M - 1, D, h, m, sec).getTime(); // LOCAL time
  }

  function aggregateCandles(candles, timeframeMinutes) {
    const result = [];
    const bucketMs = timeframeMinutes * 60 * 1000;
    let bucket = null;

    for (const c of candles) {
      const ts = parseTime(c.time);
      const bucketTime = Math.floor(ts / bucketMs) * bucketMs;

      if (!bucket || bucket.time !== bucketTime) {
        if (bucket) result.push(bucket);

        bucket = {
          time: bucketTime,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          volume: c.volume,
        };
      } else {
        bucket.high = Math.max(bucket.high, c.high);
        bucket.low = Math.min(bucket.low, c.low);
        bucket.close = c.close;
        bucket.volume += c.volume;
      }
    }

    if (bucket) result.push(bucket);
    return result;
  }

  function RSI(closes, period = 14) {
    let gains = 0,
      losses = 0;
    const rsi = Array(closes.length).fill(null);

    for (let i = 1; i <= period; i++) {
      const diff = closes[i] - closes[i - 1];
      if (diff >= 0) gains += diff;
      else losses -= diff;
    }

    let avgGain = gains / period;
    let avgLoss = losses / period;

    rsi[period] = 100 - 100 / (1 + avgGain / avgLoss);

    for (let i = period + 1; i < closes.length; i++) {
      const diff = closes[i] - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;

      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;

      rsi[i] = 100 - 100 / (1 + avgGain / avgLoss);
    }
    return rsi;
  }

  function EMA(values, period) {
    const k = 2 / (period + 1);
    const ema = [];

    let prev = values[0];
    ema.push(prev);

    for (let i = 1; i < values.length; i++) {
      const v = values[i] * k + prev * (1 - k);
      ema.push(v);
      prev = v;
    }
    return ema;
  }

  function computeIndicatorsForUniverse(allCandles, selectedSymbols) {
    const result = {};

    for (const symbol of selectedSymbols) {
      // Filter only this stock's data
      const oneMin = allCandles
        .filter((c) => c.ticker === symbol)
        .sort((a, b) => a.time - b.time);

      // Aggregate
      const tf10 = aggregateCandles(oneMin, 10);
      const tf60 = aggregateCandles(oneMin, 60);

      const close10 = tf10.map((c) => c.close);
      const close60 = tf60.map((c) => c.close);

      result[symbol] = {
        oneMin,
        tf10,
        tf60,
        ema3_10: EMA(close10, 3),
        ema10_10: EMA(close10, 10),
        rsi14_10: RSI(close10, 14),
        ema50_60: EMA(close60, 50),
      };
    }

    return result;
  }

  const top10 = selectUniverseAt925(candles).map((x) => x.symbol);
  // const topStocks = selectUniverseAt925(candles);

  const indicators = computeIndicatorsForUniverse(candles, top10);

  return indicators;
}
