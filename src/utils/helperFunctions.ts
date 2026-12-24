// This file will contain helper functions
// Just export the function and ensure they're imported where needed
import { FREQUENCIES } from "./constants";

/**
 * Formats numbers to string of USD currency
 * @param num number to convert to currency
 * @returns USD currency string with ',' for every 1000s place and '.' for decimal
 */
export const formatCurrency = (num: number): string => {
  let formatter = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    // These options are needed to round to whole numbers if that's what you want.
    //minimumFractionDigits: 0, // (this suffices for whole numbers, but will print 2500.10 as $2,500.1)
    //maximumFractionDigits: 0, // (causes 2500.99 to be printed as $2,501)
  });

  return formatter.format(num);
};

const wholeDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

/** Dollar amounts without cents, for estimates where cents mean nothing: $428,736 */
export const formatDollars = (num: number): string =>
  // Adding 0 turns -0 into 0, which would otherwise print as "-$0"
  wholeDollars.format(Math.round(num) + 0);

/**
 * Formats numbers to string with a percent sign
 * @param num number to format
 * @param round boolean whether to round, default true
 * @returns num * 100 then rounded (default) then appended with '%'
 */
export const formatPercent = (num: number, round: boolean = true): string => {
  const percentNumber = round ? Math.round(num * 100) : num * 100;
  return percentNumber + "%";
};

/**
 * This function converts a React state of type string or number to number then string.This helps with formatting like removing preceeding 0's in input.
 * @param value string or number to be converted to number then string
 * @returns string value
 */
export const formatStateValue = (value: string | number): string => {
  return Number(value).toString();
};

export const downloadCSV = (
  filename: string,
  rows: (string | number)[][],
): void => {
  const csvContent = rows
    .map((row) =>
      row
        .map((cell) => {
          const value =
            typeof cell === "number" ? Math.round(cell * 100) / 100 : cell;
          return `"${String(value).replace(/"/g, '""')}"`;
        })
        .join(","),
    )
    .join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

/** Short dollar amounts for chart axes: $950, $25k, $1.3M */
export const formatChartDollar = (v: number): string =>
  v >= 1_000_000
    ? `$${(v / 1_000_000).toFixed(1)}M`
    : v >= 1_000
      ? `$${(v / 1_000).toFixed(0)}k`
      : `$${v.toFixed(0)}`;

/** Keep a number within a range. An empty input (NaN) becomes the minimum. */
export const clamp = (v: number, min: number, max: number): number =>
  isNaN(v) ? min : Math.min(max, Math.max(min, v));
