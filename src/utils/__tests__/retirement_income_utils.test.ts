import { describe, it, expect } from "vitest";
import {
  calcDeduction,
  calcTaxableSocialSecurity,
  getRmdStartAge,
  simulateRetirementIncome,
} from "../retirement_income_utils";
import { TAX_YEAR } from "../constants";

describe("calcTaxableSocialSecurity", () => {
  it.each([
    ["single", 24000, 25000, 0],
    ["single", 24000, 30000, 2500],
    ["single", 24000, 34000, 4500],
    ["single", 24000, 34100, 4585], // continues from the first tier
    ["single", 24000, 100000, 20400], // capped at 85% of benefits
    ["single", 6000, 36000, 4700], // first tier capped at 50% of benefits
    ["mfj", 40000, 32000, 0],
    ["mfj", 40000, 44000, 6000],
    ["mfj", 40000, 50000, 11100],
  ] as const)("%s: $%i benefits, $%i provisional", (filing, ss, income, tax) =>
    expect(calcTaxableSocialSecurity(ss, income, filing)).toBeCloseTo(tax),
  );
});

describe("calcDeduction", () => {
  it.each([
    [64, 2027, 50000, "single", 16600],
    [65, 2027, 75000, "single", 16600 + 2100 + 6000],
    [65, 2027, 100000, "single", 16600 + 2100 + 4500],
    [65, 2027, 175000, "single", 16600 + 2100],
    [70, 2028, 50000, "single", 16600 + 2100 + 6000],
    [70, 2029, 50000, "single", 16600 + 2100], // senior deduction expired
    [65, 2027, 150000, "mfj", 33200 + 3400 + 12000],
    [65, 2027, 200000, "mfj", 33200 + 3400 + 6000],
    [65, 2027, 250000, "mfj", 33200 + 3400],
  ] as const)("age %i in %i with $%i (%s)", (age, year, agi, filing, total) =>
    expect(calcDeduction(age, year, agi, filing)).toBeCloseTo(total),
  );
});

describe("RMD start age", () => {
  it("is 73 for people born in 1959 and 75 for 1960", () => {
    expect(getRmdStartAge(TAX_YEAR - 1959)).toBe(73);
    expect(getRmdStartAge(TAX_YEAR - 1960)).toBe(75);
  });

  it.each([
    [TAX_YEAR - 1959, 73],
    [TAX_YEAR - 1960, 75],
  ])("simulation starting at %i takes its first RMD at %i", (age, start) => {
    const rows = simulateRetirementIncome({
      currentAge: age,
      lifeExpectancyAge: 90,
      ssnMonthlyBenefit: 0,
      ssnStartAge: 70,
      pensionMonthlyBenefit: 0,
      pensionStartAge: 65,
      otherAnnualIncome: 0,
      balance401k: 1000000,
      balanceBrokerage: 0,
      brokerageCostBasisPercent: 50,
      balanceRoth: 0,
      balanceCash: 0,
      cashInterestRate: 0,
      strategy: "set_withdrawal_rate",
      desiredAnnualIncome: 40000,
      annualGrowthRate: 0.05,
      filingStatus: "single",
    });
    expect(rows.find((r) => r.rmdAmount > 0)?.age).toBe(start);
  });

  it("applies the 65+ deductions to simulated tax", () => {
    const [row] = simulateRetirementIncome({
      currentAge: 65,
      lifeExpectancyAge: 66,
      ssnMonthlyBenefit: 0,
      ssnStartAge: 70,
      pensionMonthlyBenefit: 0,
      pensionStartAge: 65,
      otherAnnualIncome: 34700,
      balance401k: 0,
      balanceBrokerage: 0,
      brokerageCostBasisPercent: 50,
      balanceRoth: 0,
      balanceCash: 0,
      cashInterestRate: 0,
      strategy: "set_withdrawal_rate",
      desiredAnnualIncome: 34700,
      annualGrowthRate: 0.05,
      filingStatus: "single",
    });
    // 34,700 - 24,700 = 10,000 taxed at 10%
    expect(row.federalTax).toBeCloseTo(1000);
  });
});

describe("unused deductions shelter brokerage gains", () => {
  const taxOn = (gains: number, otherAnnualIncome: number) =>
    simulateRetirementIncome({
      currentAge: 65,
      lifeExpectancyAge: 66,
      ssnMonthlyBenefit: 0,
      ssnStartAge: 70,
      pensionMonthlyBenefit: 0,
      pensionStartAge: 65,
      otherAnnualIncome,
      balance401k: 0,
      balanceBrokerage: 1000000,
      brokerageCostBasisPercent: 0,
      balanceRoth: 0,
      balanceCash: 0,
      cashInterestRate: 0,
      strategy: "set_withdrawal_rate",
      desiredAnnualIncome: gains + otherAnnualIncome,
      annualGrowthRate: 0,
      filingStatus: "single",
    })[0].federalTax;

  it("owes nothing on $75,000 of gains with no other income", () => {
    // 75,000 - 24,700 deduction = 50,300, inside the 0% bracket
    expect(taxOn(75000, 0)).toBe(0);
  });

  it("does not shelter gains once other income uses the deduction", () => {
    // MAGI 100,000 → deduction 16,600 + 2,100 + 4,500 = 23,200
    // ordinary 6,800 at 10%; gains stack to 76,800, so 25,750 is taxed at 15%
    expect(taxOn(70000, 30000)).toBeCloseTo(680 + 25750 * 0.15);
  });
});
