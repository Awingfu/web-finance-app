import { describe, it, expect } from "vitest";
import { calcRothVsTraditional } from "../roth_traditional_utils";
import { getPresetTable } from "../retirement_tax_tables";

describe("calcRothVsTraditional burndown", () => {
  it("uses the unused standard deduction on savings withdrawals", () => {
    const { burndownData } = calcRothVsTraditional({
      currentAge: 55,
      retirementAge: 65,
      lifeExpectancyAge: 90,
      annualContribution: 25500,
      currentIncome: 300000,
      filingStatus: "single",
      growthRate: 0.05,
      retirementOtherIncome: 0,
      retirement401kWithdrawal: 70000,
      retirementTaxTable: getPresetTable("federal", "single"),
    });
    // First year funded entirely by savings. About $63,700 is withdrawn, which is above
    // the 0% bracket ($51,050) but below it once the $16,600 deduction applies.
    const year = burndownData.find((d) => d.age > 65 && d.annualTradNet === 0);
    expect(year?.tradSavingsNet).toBeGreaterThan(60000);
    expect(year?.annualTaxesPaid).toBe(0);
  });
});
