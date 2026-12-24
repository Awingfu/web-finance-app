/**
 * Roth vs Traditional 401k Comparison Utilities
 *
 * Compares after-tax wealth at retirement between Roth and Traditional 401k
 * contributions at equal annual amounts.
 *
 * Fair comparison assumption: the annual tax savings from a Traditional
 * contribution (contribution × marginalRate) are invested and grow at the same
 * rate as the 401k. This makes the two strategies apples-to-apples.
 *
 * Break-even: Traditional wins when retirement effective rate < current marginal
 * rate; Roth wins when retirement effective rate > current marginal rate.
 *
 * The retirement effective rate is computed from the selected tax table + the
 * user's expected retirement income (other ordinary income + 401k withdrawal).
 */

export { type FilingStatus } from "./retirement_tax_tables";

import type { FilingStatus, RetirementTaxTable } from "./retirement_tax_tables";
export type { RetirementTaxTable } from "./retirement_tax_tables";

import {
  calcTaxFromTable,
  calcLtcgTax,
  computeTaxableLtcg,
  getMarginalRateFromTable,
  getEffectiveIncrementalRate,
  getPresetTable,
  STD_DEDUCTION_SINGLE,
  STD_DEDUCTION_MFJ,
} from "./retirement_tax_tables";
import { TAX_YEAR } from "./constants";

export const ROTH_TRAD_LAST_UPDATED = TAX_YEAR;

/** LTCG tax on a savings withdrawal, after any deduction ordinary income didn't use. */
function calcSavingsTax(
  withdrawal: number,
  ordinaryIncome: number,
  deduction: number,
  filing: FilingStatus,
): number {
  return calcLtcgTax(
    computeTaxableLtcg(ordinaryIncome, withdrawal, deduction),
    Math.max(0, ordinaryIncome - deduction),
    filing,
  );
}

/**
 * Binary-search for the gross savings withdrawal that yields `targetNet`
 * after LTCG tax stacked on top of `ordinaryIncome` (before the deduction).
 */
function calcSavingsGrossForNet(
  targetNet: number,
  ordinaryIncome: number,
  deduction: number,
  filing: FilingStatus,
): number {
  if (targetNet <= 0) return 0;
  let lo = targetNet;
  let hi = targetNet / 0.8 + 1; // worst-case 20% LTCG → upper bound
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    const net = mid - calcSavingsTax(mid, ordinaryIncome, deduction, filing);
    if (net < targetNet) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

// ─── Helpers based on current-year brackets ───────────────────────────

export function getStdDeduction(filing: FilingStatus): number {
  return filing === "mfj" ? STD_DEDUCTION_MFJ : STD_DEDUCTION_SINGLE;
}

/** Marginal rate on current income using current-year federal brackets. */
export function getMarginalRate(
  grossIncome: number,
  filing: FilingStatus,
): number {
  return getMarginalRateFromTable(
    grossIncome,
    getPresetTable("federal", filing),
  );
}

/** Effective rate (total tax ÷ gross income) using current-year federal brackets. */
export function getEffectiveRate(
  grossIncome: number,
  filing: FilingStatus,
): number {
  if (grossIncome <= 0) return 0;
  const table = getPresetTable("federal", filing);
  return calcTaxFromTable(grossIncome, table) / grossIncome;
}

/** Future value of an end-of-year ordinary annuity. */
function annuityFV(annual: number, rate: number, years: number): number {
  if (years <= 0) return 0;
  if (rate === 0) return annual * years;
  return annual * ((Math.pow(1 + rate, years) - 1) / rate);
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RothTraditionalInputs {
  currentAge: number;
  retirementAge: number;
  annualContribution: number;
  currentIncome: number;
  filingStatus: FilingStatus;
  growthRate: number; // decimal, e.g. 0.07
  // Retirement income inputs (used to compute effective rate via tax table)
  retirementOtherIncome: number; // SS + ordinary wages — NOT dividends/LTCG
  retirement401kWithdrawal: number; // expected annual 401k/IRA withdrawal
  lifeExpectancyAge: number; // age to project retirement burndown through
  retirementTaxTable: RetirementTaxTable; // selected or custom table
}

export interface SensitivityPoint {
  rate: number; // integer %, e.g. 22
  rateLabel: string; // "22%"
  traditional: number; // after-tax value of Traditional at this rate
  roth: number; // after-tax value of Roth
}

export interface YearlyDataPoint {
  age: number;
  accountBalance: number; // year-end 401k balance (same for both Trad and Roth)
  taxSavingsBalance: number; // cumulative reinvested tax savings (Traditional only)
}

export interface BurndownPoint {
  age: number;
  rothBalance: number; // Roth account balance remaining
  tradBalance: number; // Traditional 401k balance remaining
  tradSavings: number; // Reinvested tax savings account (Traditional bonus)
  tradTotal: number; // tradBalance + tradSavings (total Traditional assets)
  annualTaxesPaid: number; // total taxes paid this year (ordinary + LTCG)
  annualTradNet: number; // net from 401k withdrawal only (after ordinary income tax)
  tradSavingsNet: number; // net from savings withdrawal (after dynamic LTCG tax) — shown separately
  annualRothNet: number; // net spendable from Roth withdrawal (tax-free)
  cumTaxesPaid: number; // cumulative taxes paid in retirement so far
}

export interface RothTraditionalResult {
  // Current year
  currentMarginalRate: number;
  currentEffectiveRate: number;
  annualTaxSavings: number;

  // Retirement
  yearsToRetirement: number;
  grossBalanceAtRetirement: number; // pre-tax account balance (same for both)
  estimatedRetirementRate: number; // effective incremental rate from tax table + income inputs

  // After-tax comparison:
  //   Traditional = grossBalance × (1 − retRate) + FV(annualTaxSavings)
  //   Roth        = grossBalance  (tax-free)
  afterTaxTraditional: number;
  afterTaxRoth: number;
  winner: "roth" | "traditional" | "tie";
  advantageAmount: number; // positive = Roth wins, negative = Traditional wins

  // Break-even = current marginal rate (exact under the reinvestment assumption)
  breakEvenRate: number;

  sensitivityData: SensitivityPoint[];
  yearlyData: YearlyDataPoint[];
  burndownData: BurndownPoint[];
  annualTaxesPaidEachYear: number; // taxes on the fixed annual 401k withdrawal
  annualTradNetIncome: number; // Traditional net 401k take-home per year (after taxes)
  annualRothNetIncome: number; // Roth net take-home per year (full withdrawal, no taxes)
}

// ─── Main calculation ─────────────────────────────────────────────────────────

export function calcRothVsTraditional(
  inputs: RothTraditionalInputs,
): RothTraditionalResult {
  const {
    currentAge,
    retirementAge,
    annualContribution,
    currentIncome,
    filingStatus,
    growthRate,
    retirementOtherIncome,
    retirement401kWithdrawal,
    retirementTaxTable,
  } = inputs;

  const years = Math.max(0, retirementAge - currentAge);
  const marginalRate = getMarginalRate(currentIncome, filingStatus);
  const effectiveRate = getEffectiveRate(currentIncome, filingStatus);

  const annualTaxSavings = annualContribution * marginalRate;
  const grossBalance = annuityFV(annualContribution, growthRate, years);
  const fvTaxSavings = annuityFV(annualTaxSavings, growthRate, years);

  // Effective incremental rate on 401k withdrawals from the selected tax table.
  // If no withdrawal specified, fall back to marginal rate at the other-income level.
  const estimatedRetirementRate =
    retirement401kWithdrawal > 0
      ? getEffectiveIncrementalRate(
          retirementOtherIncome,
          retirement401kWithdrawal,
          retirementTaxTable,
        )
      : getMarginalRateFromTable(retirementOtherIncome, retirementTaxTable);

  const afterTaxTrad =
    grossBalance * (1 - estimatedRetirementRate) + fvTaxSavings;
  const afterTaxRoth = grossBalance;

  const advantage = afterTaxRoth - afterTaxTrad;
  const winner: RothTraditionalResult["winner"] =
    advantage > 500 ? "roth" : advantage < -500 ? "traditional" : "tie";

  // Break-even = current marginal rate (exact under the reinvestment assumption)
  const breakEvenRate = marginalRate;

  // Sensitivity data: 0–50% in 1pp steps
  const sensitivityData: SensitivityPoint[] = [];
  for (let rp = 0; rp <= 50; rp++) {
    const rate = rp / 100;
    sensitivityData.push({
      rate: rp,
      rateLabel: `${rp}%`,
      traditional: grossBalance * (1 - rate) + fvTaxSavings,
      roth: afterTaxRoth,
    });
  }

  // Yearly balance data
  const yearlyData: YearlyDataPoint[] = [];
  let accountBal = 0;
  let savingsBal = 0;
  for (let y = 1; y <= years; y++) {
    accountBal = (accountBal + annualContribution) * (1 + growthRate);
    savingsBal = (savingsBal + annualTaxSavings) * (1 + growthRate);
    yearlyData.push({
      age: currentAge + y,
      accountBalance: accountBal,
      taxSavingsBalance: savingsBal,
    });
  }

  // Burndown: simulate annual withdrawals from retirement to life expectancy.
  // Traditional draws from 401k first (ordinary income tax), then from reinvested
  // savings when 401k is depleted. Savings withdrawals are taxed at dynamic LTCG
  // rates (current-year brackets, stacked on top of ordinary income), and the gross
  // withdrawal is sized to match the same net income as the 401k phase.
  const annualTaxOnWithdrawal =
    estimatedRetirementRate * retirement401kWithdrawal;
  const annualTradNetIncome = retirement401kWithdrawal - annualTaxOnWithdrawal;
  const annualRothNetIncome = retirement401kWithdrawal;
  const retirementYears = Math.max(0, inputs.lifeExpectancyAge - retirementAge);

  const burndownData: BurndownPoint[] = [
    {
      age: retirementAge,
      rothBalance: grossBalance,
      tradBalance: grossBalance,
      tradSavings: fvTaxSavings,
      tradTotal: grossBalance + fvTaxSavings,
      annualTaxesPaid: 0,
      annualTradNet: 0,
      tradSavingsNet: 0,
      annualRothNet: 0,
      cumTaxesPaid: 0,
    },
  ];
  let bRoth = grossBalance;
  let bTrad = grossBalance;
  let bSavings = fvTaxSavings;
  let cumTax = 0;
  for (let y = 1; y <= retirementYears; y++) {
    // Roth: withdrawal capped by available Roth balance (independent of Traditional)
    const actualRothWithdrawal = Math.min(bRoth, retirement401kWithdrawal);

    // Traditional: draw from 401k first, then top up from savings.
    const actualTradWithdrawal = Math.min(bTrad, retirement401kWithdrawal);

    // Ordinary income tax on the 401k portion
    const actualTradTax =
      actualTradWithdrawal > 0
        ? getEffectiveIncrementalRate(
            retirementOtherIncome,
            actualTradWithdrawal,
            retirementTaxTable,
          ) * actualTradWithdrawal
        : 0;

    // Net needed from savings = target steady-state net minus what 401k provided.
    const netFrom401k = actualTradWithdrawal - actualTradTax;
    const netNeededFromSavings = Math.max(0, annualTradNetIncome - netFrom401k);

    // Ordinary income this year (for LTCG bracket stacking).
    const ordinaryIncome = retirementOtherIncome + actualTradWithdrawal;

    // Gross up savings withdrawal so after-LTCG net matches the 401k-phase net.
    const savingsGrossTarget = calcSavingsGrossForNet(
      netNeededFromSavings,
      ordinaryIncome,
      retirementTaxTable.standardDeduction,
      filingStatus,
    );
    const savingsWithdrawal = Math.min(bSavings, savingsGrossTarget);

    // Dynamic LTCG tax on the actual (possibly capped) savings withdrawal.
    const savingsTax = calcSavingsTax(
      savingsWithdrawal,
      ordinaryIncome,
      retirementTaxTable.standardDeduction,
      filingStatus,
    );

    cumTax += actualTradTax + savingsTax;

    bRoth = (bRoth - actualRothWithdrawal) * (1 + growthRate);
    bTrad = (bTrad - actualTradWithdrawal) * (1 + growthRate);
    bSavings = (bSavings - savingsWithdrawal) * (1 + growthRate);

    burndownData.push({
      age: retirementAge + y,
      rothBalance: bRoth,
      tradBalance: bTrad,
      tradSavings: bSavings,
      tradTotal: bTrad + bSavings,
      annualTaxesPaid: actualTradTax + savingsTax,
      annualTradNet: actualTradWithdrawal - actualTradTax, // 401k portion only
      tradSavingsNet: savingsWithdrawal - savingsTax, // savings portion (LTCG taxed, shown in gold)
      annualRothNet: actualRothWithdrawal,
      cumTaxesPaid: cumTax,
    });
  }

  return {
    currentMarginalRate: marginalRate,
    currentEffectiveRate: effectiveRate,
    annualTaxSavings,
    yearsToRetirement: years,
    grossBalanceAtRetirement: grossBalance,
    estimatedRetirementRate,
    afterTaxTraditional: afterTaxTrad,
    afterTaxRoth,
    winner,
    advantageAmount: advantage,
    breakEvenRate,
    sensitivityData,
    yearlyData,
    burndownData,
    annualTaxesPaidEachYear: annualTaxOnWithdrawal,
    annualTradNetIncome,
    annualRothNetIncome,
  };
}
