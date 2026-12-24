/**
 * Federal Withholding Source: https://www.irs.gov/publications/p15t Manual Payroll Systems W4 after 2020
 * Federal Withholding Source PDF: https://www.irs.gov/pub/irs-pdf/p15t.pdf (2027)
 * W4 Reference for math checks: https://www.irs.gov/pub/irs-pdf/fw4.pdf
 * FICA and Medicare Tax Source: https://www.nerdwallet.com/article/taxes/fica-tax-withholding
 * Additional Medicare Tax Source https://www.irs.gov/taxtopics/tc560
 * This file contains Federal, FICA (Social Security), and Medicare withholding
 * We also assume only Biweekly, Semimonthly, and Monthly pay periods for Married or Single tax classes
 */
import { PAY_SCHEDULE, TAX_CLASSES, TAX_YEAR } from "./constants";

interface Withholding {
  [key: string]: number[][];
}

export const PAYROLL_LAST_UPDATED = TAX_YEAR; // used for frontend display

// Withholding will be in the format [min wage, max wage, cumulative withholding from above rows, withholding rate]
const BIWEEKLY_WITHHOLDING: Withholding = {
  [TAX_CLASSES.MARRIED_FILING_JOINTLY]: [
    [0, 1277, 0, 0.0],
    [1277, 2262, 0, 0.1],
    [2262, 5279, 98.5, 0.12],
    [5279, 9671, 460.54, 0.22],
    [9671, 17302, 1426.78, 0.24],
    [17302, 21627, 3258.22, 0.32],
    [21627, 31802, 4642.22, 0.35],
    [31802, Infinity, 8203.47, 0.37],
  ],
  [TAX_CLASSES.SINGLE]: [
    [0, 638, 0, 0.0],
    [638, 1131, 0, 0.1],
    [1131, 2639, 49.3, 0.12],
    [2639, 4836, 230.26, 0.22],
    [4836, 8651, 713.6, 0.24],
    [8651, 10813, 1629.2, 0.32],
    [10813, 26076, 2321.04, 0.35],
    [26076, Infinity, 7663.09, 0.37],
  ],
};

const SEMIMONTHLY_WITHHOLDING: Withholding = {
  [TAX_CLASSES.MARRIED_FILING_JOINTLY]: [
    [0, 1383, 0, 0.0],
    [1383, 2450, 0, 0.1],
    [2450, 5719, 106.7, 0.12],
    [5719, 10477, 498.98, 0.22],
    [10477, 18744, 1545.74, 0.24],
    [18744, 23429, 3529.82, 0.32],
    [23429, 34452, 5029.02, 0.35],
    [34452, Infinity, 8887.07, 0.37],
  ],
  [TAX_CLASSES.SINGLE]: [
    [0, 692, 0, 0.0],
    [692, 1225, 0, 0.1],
    [1225, 2859, 53.3, 0.12],
    [2859, 5239, 249.38, 0.22],
    [5239, 9372, 772.98, 0.24],
    [9372, 11715, 1764.9, 0.32],
    [11715, 28249, 2514.66, 0.35],
    [28249, Infinity, 8301.56, 0.37],
  ],
};

const MONTHLY_WITHHOLDING: Withholding = {
  [TAX_CLASSES.MARRIED_FILING_JOINTLY]: [
    [0, 2767, 0, 0.0],
    [2767, 4900, 0, 0.1],
    [4900, 11438, 213.3, 0.12],
    [11438, 20954, 997.86, 0.22],
    [20954, 37488, 3091.38, 0.24],
    [37488, 46858, 7059.54, 0.32],
    [46858, 68904, 10057.94, 0.35],
    [68904, Infinity, 17774.04, 0.37],
  ],
  [TAX_CLASSES.SINGLE]: [
    [0, 1383, 0, 0.0],
    [1383, 2450, 0, 0.1],
    [2450, 5719, 106.7, 0.12],
    [5719, 10477, 498.98, 0.22],
    [10477, 18744, 1545.74, 0.24],
    [18744, 23429, 3529.82, 0.32],
    [23429, 56498, 5029.02, 0.35],
    [56498, Infinity, 16603.17, 0.37],
  ],
};

// This is done individually so tax class doesn't matter.
// Income over the threshold is no longer taxed, hence we see a 0 rate.
// 2027 wage base: https://www.journalofaccountancy.com/news/2026/oct/social-security-wage-base-and-cola-announced-for-2027/
export const FICA_INCOME_CAP = 192300;
const FICA_TAX_RATE = 0.062; // Technically employer also pays 6.2%, but we're only concerned with employee withholding here
const FICA_WITHHOLDING: Withholding = {
  [TAX_CLASSES.SINGLE]: [
    [0, FICA_INCOME_CAP, 0, FICA_TAX_RATE],
    [FICA_INCOME_CAP, Infinity, FICA_INCOME_CAP * FICA_TAX_RATE, 0.0],
  ],
};

// Married filing jointly is actually different here.
// Income over the threshold is an additional 0.9% so 0.0145 + 0.009 = 0.0235 for the rate above threshold
// ignoring head of household as it's the same as single and not used in any calculators
const MEDICARE_INCOME_CAP_SINGLE = 200000;
const MEDICARE_INCOME_CAP_MARRIED = 250000;
const MEDICARE_INCOME_CAP_SEPARATE = 125000;
const MEDICARE_TAX_RATE = 0.0145;
const MEDICARE_ADDITIONAL_TAX_RATE = 0.009;
const MEDICARE_TOP_RATE = MEDICARE_TAX_RATE + MEDICARE_ADDITIONAL_TAX_RATE;
const MEDICARE_WITHHOLDING: Withholding = {
  [TAX_CLASSES.SINGLE]: [
    [0, MEDICARE_INCOME_CAP_SINGLE, 0, MEDICARE_TAX_RATE],
    [
      MEDICARE_INCOME_CAP_SINGLE,
      Infinity,
      MEDICARE_INCOME_CAP_SINGLE * MEDICARE_TAX_RATE,
      MEDICARE_TOP_RATE,
    ],
  ],
  [TAX_CLASSES.MARRIED_FILING_JOINTLY]: [
    [0, MEDICARE_INCOME_CAP_MARRIED, 0, MEDICARE_TAX_RATE],
    [
      MEDICARE_INCOME_CAP_MARRIED,
      Infinity,
      MEDICARE_INCOME_CAP_MARRIED * MEDICARE_TAX_RATE,
      MEDICARE_TOP_RATE,
    ],
  ],
  [TAX_CLASSES.MARRIED_FILING_SEPARATELY]: [
    [0, MEDICARE_INCOME_CAP_SEPARATE, 0, MEDICARE_TAX_RATE],
    [
      MEDICARE_INCOME_CAP_SEPARATE,
      Infinity,
      MEDICARE_INCOME_CAP_SEPARATE * MEDICARE_TAX_RATE,
      MEDICARE_TOP_RATE,
    ],
  ],
};

/**
 * This function returns the total federal taxes to withhold from a paycheck given a wage, tax class, and pay period.
 * Note: Head of Household is unused in any calculators, so defaulting it to Single.
 * @param taxableWage
 * @param rawTaxClass
 * @param payPeriod
 * @returns
 */
export const getFederalWithholding = (
  taxableWage: number,
  rawTaxClass: TAX_CLASSES,
  payPeriod: PAY_SCHEDULE,
): number => {
  let taxClass = rawTaxClass;
  if (
    taxClass === TAX_CLASSES.MARRIED_FILING_SEPARATELY ||
    taxClass === TAX_CLASSES.HEAD_OF_HOUSEHOLD
  ) {
    taxClass = TAX_CLASSES.SINGLE;
  }
  let withholdingBrackets = BIWEEKLY_WITHHOLDING[taxClass];
  switch (payPeriod) {
    case PAY_SCHEDULE.BIWEEKLY:
      break;
    case PAY_SCHEDULE.SEMIMONTHLY:
      withholdingBrackets = SEMIMONTHLY_WITHHOLDING[taxClass];
      break;
    case PAY_SCHEDULE.MONTHLY:
      withholdingBrackets = MONTHLY_WITHHOLDING[taxClass];
      break;
    default:
      console.log(
        "Unsupported pay period used to call getFederalWithholding. Defaulting to biweekly.",
      );
      break;
  }

  let row = 0;
  // increment row while not the last row and the max wage at current row is less than taxableWage
  // in other words, stop when we're at the last row, or the current max wage is higher than our taxableWage
  while (
    row < withholdingBrackets.length - 1 &&
    withholdingBrackets[row][1] < taxableWage
  ) {
    row += 1;
  }
  return (
    withholdingBrackets[row][2] +
    (taxableWage - withholdingBrackets[row][0]) * withholdingBrackets[row][3]
  );
};

export const getFederalMarginalRate = (
  taxableWage: number,
  rawTaxClass: TAX_CLASSES,
  payPeriod: PAY_SCHEDULE,
): number => {
  let taxClass = rawTaxClass;
  if (
    taxClass === TAX_CLASSES.MARRIED_FILING_SEPARATELY ||
    taxClass === TAX_CLASSES.HEAD_OF_HOUSEHOLD
  ) {
    taxClass = TAX_CLASSES.SINGLE;
  }
  let withholdingBrackets = BIWEEKLY_WITHHOLDING[taxClass];
  switch (payPeriod) {
    case PAY_SCHEDULE.BIWEEKLY:
      break;
    case PAY_SCHEDULE.SEMIMONTHLY:
      withholdingBrackets = SEMIMONTHLY_WITHHOLDING[taxClass];
      break;
    case PAY_SCHEDULE.MONTHLY:
      withholdingBrackets = MONTHLY_WITHHOLDING[taxClass];
      break;
    default:
      break;
  }
  let row = 0;
  while (
    row < withholdingBrackets.length - 1 &&
    withholdingBrackets[row][1] < taxableWage
  ) {
    row += 1;
  }
  return withholdingBrackets[row][3];
};

export const getFICAMarginalRate = (annualIncome: number): number =>
  annualIncome >= FICA_INCOME_CAP ? 0 : FICA_TAX_RATE;

export const getMedicareMarginalRate = (
  annualIncome: number,
  tax_class: TAX_CLASSES,
): number => {
  const brackets = MEDICARE_WITHHOLDING[tax_class];
  if (!brackets) return MEDICARE_TAX_RATE;
  return annualIncome >= brackets[1][0] ? MEDICARE_TOP_RATE : MEDICARE_TAX_RATE;
};

export const maxFICAContribution = FICA_WITHHOLDING[TAX_CLASSES.SINGLE][1][2];
export const getFICATaxRate = FICA_WITHHOLDING[TAX_CLASSES.SINGLE][0][3];
export const getFICAWithholding = (annualIncome: number): number => {
  const withholdingBrackets = FICA_WITHHOLDING[TAX_CLASSES.SINGLE];
  if (annualIncome >= withholdingBrackets[1][0]) {
    return maxFICAContribution;
  }
  return annualIncome * withholdingBrackets[0][3];
};

export const getMedicareWithholding = (
  annualIncome: number,
  tax_class: TAX_CLASSES,
): number => {
  const withholdingBrackets = MEDICARE_WITHHOLDING[tax_class];
  const threshold = withholdingBrackets[1][0];
  if (annualIncome >= threshold) {
    return (
      withholdingBrackets[1][2] +
      (annualIncome - threshold) * withholdingBrackets[1][3]
    );
  }
  return annualIncome * withholdingBrackets[0][3];
};
