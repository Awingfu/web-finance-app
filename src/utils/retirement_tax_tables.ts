/**
 * Retirement Tax Table utilities
 *
 * Defines TaxBracket / RetirementTaxTable types, preset tables for common
 * scenarios, and helper functions for computing tax from a table.
 *
 * Key function: getEffectiveIncrementalRate — computes the blended marginal
 * rate on a 401k withdrawal stacked on top of other ordinary income, accounting
 * for standard deduction and bracket fill-up. This is more accurate than using
 * a single flat marginal rate.
 */

import { TAX_YEAR } from "./constants";

export interface TaxBracket {
  min: number; // lower bound of taxable income
  max: number; // upper bound — Infinity for the top bracket
  rate: number; // marginal rate as a decimal, e.g. 0.22
}

export interface RetirementTaxTable {
  id: string;
  name: string;
  description: string;
  standardDeduction: number;
  brackets: TaxBracket[]; // must be ordered ascending by min
}

export type FilingStatus = "single" | "mfj";
export type PresetId = "federal" | "federal_plus10";

// ─── 2027 Bracket Data ────────────────────────────────────────────────────────
// Source: Rev. Proc. 2026-35 — https://www.irs.gov/pub/irs-drop/rp-26-35.pdf

export const BRACKETS_SINGLE: TaxBracket[] = [
  { min: 0, max: 12800, rate: 0.1 },
  { min: 12800, max: 52025, rate: 0.12 },
  { min: 52025, max: 109125, rate: 0.22 },
  { min: 109125, max: 208325, rate: 0.24 },
  { min: 208325, max: 264550, rate: 0.32 },
  { min: 264550, max: 661375, rate: 0.35 },
  { min: 661375, max: Infinity, rate: 0.37 },
];

export const BRACKETS_MFJ: TaxBracket[] = [
  { min: 0, max: 25600, rate: 0.1 },
  { min: 25600, max: 104050, rate: 0.12 },
  { min: 104050, max: 218250, rate: 0.22 },
  { min: 218250, max: 416650, rate: 0.24 },
  { min: 416650, max: 529100, rate: 0.32 },
  { min: 529100, max: 793650, rate: 0.35 },
  { min: 793650, max: Infinity, rate: 0.37 },
];

export const STD_DEDUCTION_SINGLE = 16600;
export const STD_DEDUCTION_MFJ = 33200;

// Extra standard deduction for each person 65 or older
export const STD_DEDUCTION_65_EXTRA_SINGLE = 2100;
export const STD_DEDUCTION_65_EXTRA_MFJ = 1700; // per spouse

// Temporary senior deduction for each person 65 or older, 2025 through 2028.
// Not indexed for inflation. Each person's amount shrinks by 6% of income above the threshold.
// Source: https://www.irs.gov/newsroom/check-your-eligibility-for-the-new-enhanced-deduction-for-seniors
export const SENIOR_DEDUCTION = 6000;
export const SENIOR_DEDUCTION_LAST_YEAR = 2028;
export const SENIOR_DEDUCTION_PHASE_OUT_RATE = 0.06;
export const SENIOR_DEDUCTION_PHASE_OUT_START_SINGLE = 75000;
export const SENIOR_DEDUCTION_PHASE_OUT_START_MFJ = 150000;

// ─── Preset factory ───────────────────────────────────────────────────────────

/** Returns a preset RetirementTaxTable for the given scenario and filing status. */
export function getPresetTable(
  presetId: PresetId,
  filing: FilingStatus,
): RetirementTaxTable {
  const isMfj = filing === "mfj";
  const baseBrackets = isMfj ? BRACKETS_MFJ : BRACKETS_SINGLE;
  const baseDeduction = isMfj ? STD_DEDUCTION_MFJ : STD_DEDUCTION_SINGLE;
  const filingLabel = isMfj ? "Married Filing Jointly" : "Single";

  if (presetId === "federal") {
    return {
      id: `federal_${filing}`,
      name: `${TAX_YEAR} Federal (${filingLabel})`,
      description: `${TAX_YEAR} U.S. federal income tax brackets with standard deduction.`,
      standardDeduction: baseDeduction,
      brackets: baseBrackets,
    };
  }

  // federal_plus10: each bracket rate + 10%, capped at 50%
  return {
    id: `federal_plus10_${filing}`,
    name: `${TAX_YEAR} Federal +10% (${filingLabel})`,
    description:
      `${TAX_YEAR} federal brackets with each rate raised by 10 percentage points. ` +
      "Represents a hypothetical future where Congress raises tax rates.",
    standardDeduction: baseDeduction,
    brackets: baseBrackets.map((b) => ({
      ...b,
      rate: Math.min(0.5, b.rate + 0.1),
    })),
  };
}

// ─── Calculation helpers ──────────────────────────────────────────────────────

/** Federal income tax owed on gross income using a given tax table. */
export function calcTaxFromTable(
  grossIncome: number,
  table: RetirementTaxTable,
): number {
  const taxable = Math.max(0, grossIncome - table.standardDeduction);
  if (taxable <= 0) return 0;
  let tax = 0;
  for (const { min, max, rate } of table.brackets) {
    if (taxable <= min) break;
    tax += (Math.min(taxable, max) - min) * rate;
  }
  return tax;
}

/** The marginal bracket rate that applies at a given gross income. */
export function getMarginalRateFromTable(
  grossIncome: number,
  table: RetirementTaxTable,
): number {
  const taxable = Math.max(0, grossIncome - table.standardDeduction);
  for (const { min, max, rate } of table.brackets) {
    if (taxable >= min && taxable < max) return rate;
  }
  return table.brackets[table.brackets.length - 1]?.rate ?? 0;
}

// ─── LTCG brackets (2027) ────────────────────────────────────────────────────
// Thresholds are against taxable income; LTCG stacks on top of ordinary income.

export const LTCG_BRACKETS_SINGLE: [number, number, number][] = [
  [0, 51050, 0.0],
  [51050, 563200, 0.15],
  [563200, Infinity, 0.2],
];

export const LTCG_BRACKETS_MFJ: [number, number, number][] = [
  [0, 102100, 0.0],
  [102100, 633600, 0.15],
  [633600, Infinity, 0.2],
];

/**
 * Gains left to tax after deductions. Ordinary income uses the deduction first;
 * any leftover shelters gains.
 */
export function computeTaxableLtcg(
  ordinaryIncome: number,
  gains: number,
  deduction: number,
): number {
  const deductionRemaining = Math.max(0, deduction - ordinaryIncome);
  return Math.max(0, gains - deductionRemaining);
}

/**
 * LTCG tax on `gains` stacked on top of `taxableOrdinary` (post-deduction)
 * ordinary income. Both parameters are taxable-income values (post standard deduction);
 * use computeTaxableLtcg to get taxable gains.
 */
export function calcLtcgTax(
  gains: number,
  taxableOrdinary: number,
  filing: FilingStatus,
): number {
  if (gains <= 0) return 0;
  const brackets = filing === "mfj" ? LTCG_BRACKETS_MFJ : LTCG_BRACKETS_SINGLE;
  let tax = 0;
  let remaining = gains;
  for (const [min, max, rate] of brackets) {
    if (taxableOrdinary >= max) continue;
    const room = max - Math.max(min, taxableOrdinary);
    const inBracket = Math.min(remaining, room);
    tax += inBracket * rate;
    remaining -= inBracket;
    if (remaining <= 0) break;
  }
  return tax;
}

/**
 * Effective incremental tax rate on a 401k withdrawal stacked on top of other
 * ordinary income (e.g. Social Security + wages — NOT dividends or LTCG).
 *
 *   = (tax(otherIncome + withdrawal) − tax(otherIncome)) / withdrawal
 *
 * Accounts for the standard deduction and how other income fills lower brackets,
 * giving the true blended marginal cost of the 401k/IRA money.
 */
export function getEffectiveIncrementalRate(
  otherIncome: number,
  withdrawal: number,
  table: RetirementTaxTable,
): number {
  if (withdrawal <= 0) return 0;
  const taxWithout = calcTaxFromTable(otherIncome, table);
  const taxWith = calcTaxFromTable(otherIncome + withdrawal, table);
  return (taxWith - taxWithout) / withdrawal;
}
