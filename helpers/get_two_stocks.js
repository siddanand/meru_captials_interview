import { readCSV } from "./csv_parser.js";

export async function getTwoStocks(stockA, stockB, file) {
  const candles = await readCSV(`./db/${file}.csv`);
  if (!candles) return false;
  const stockA_data = candles
    .filter((c) => c.ticker === stockA)
    .sort((a, b) => a.time - b.time);

  const stockB_data = candles
    .filter((c) => c.ticker === stockB)
    .sort((a, b) => a.time - b.time);

  return { stockA_data, stockB_data };
}
