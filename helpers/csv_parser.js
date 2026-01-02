import fs from "fs";
import csv from "csv-parser";

export function readCSV(fileName) {
  return new Promise((resolve, reject) => {
    if (!fs.existsSync(fileName)) {
      // Important: reject instead of crashing
      return reject(new Error("FILE_NOT_FOUND"));
    }

    const results = [];

    fs.createReadStream(fileName)
      .on("error", (err) => reject(err)) // stream error
      .pipe(csv())
      .on("data", (row) => {
        for (const k in row) {
          const v = row[k];
          if (v !== "" && !isNaN(v)) row[k] = Number(v);
        }
        results.push(row);
      })
      .on("end", () => resolve(results));
  });
}
