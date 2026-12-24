import { describe, it, expect } from "vitest";
import { PAY_SCHEDULE, TAX_CLASSES } from "../constants";
import {
  calcTaxFromTable,
  getPresetTable,
  type FilingStatus,
} from "../retirement_tax_tables";
import { getFederalWithholding } from "../withholdings_federal";
import {
  US_STATES_MAP,
  determineStateTaxesWithheld,
} from "../withholdings_state";
import {
  getLocalMarginalRate,
  getLocalWithholding,
} from "../withholdings_local";

const { SINGLE, MARRIED_FILING_JOINTLY: MFJ } = TAX_CLASSES;

// The annual brackets and the paycheck withholding tables are entered separately.
// If one is updated for a new tax year and the other is not, this fails.
describe("federal annual brackets agree with paycheck withholding", () => {
  const cases = [25000, 60000, 110000, 220000, 300000, 700000, 1000000].flatMap(
    (income): [FilingStatus, TAX_CLASSES, number][] => [
      ["single", SINGLE, income],
      ["mfj", MFJ, income],
    ],
  );
  it.each(cases)("%s (%s) at $%i", (filing, taxClass, income) => {
    const annual = calcTaxFromTable(income, getPresetTable("federal", filing));
    const withheld =
      getFederalWithholding(income / 12, taxClass, PAY_SCHEDULE.MONTHLY) * 12;
    expect(Math.abs(annual - withheld)).toBeLessThan(5); // table rounding
  });
});

// Tax at each bracket edge, as printed in Rev. Proc. 2026-35
describe("federal brackets match the IRS tables", () => {
  it.each([
    ["single", 16600, [1280, 5987, 18549, 42357, 60349, 199237.75]],
    ["mfj", 33200, [2560, 11974, 37098, 84714, 120698, 213290.5]],
  ] as [FilingStatus, number, number[]][])("%s", (filing, deduction, taxes) => {
    const table = getPresetTable("federal", filing);
    expect(table.standardDeduction).toBe(deduction);
    taxes.forEach((tax, i) =>
      expect(
        calcTaxFromTable(table.brackets[i].max + deduction, table),
      ).toBeCloseTo(tax, 2),
    );
  });
});

describe("state tables", () => {
  it("cumulative tax and bracket edges are consistent", () => {
    for (const state of Object.values(US_STATES_MAP)) {
      for (const brackets of [state.brackets, state.marriedBrackets]) {
        let cumulative = 0;
        brackets?.forEach(([min, max, base, rate], i) => {
          expect(Math.abs(base - cumulative), state.name).toBeLessThan(0.02);
          if (i > 0) expect(min, state.name).toBe(brackets[i - 1][1]);
          cumulative += (max - min) * rate;
        });
      }
    }
  });

  it("never returns negative tax below the standard deduction", () => {
    for (const abbreviation of Object.keys(US_STATES_MAP)) {
      expect(
        determineStateTaxesWithheld(abbreviation, 1000, SINGLE),
      ).toBeGreaterThanOrEqual(0);
    }
  });

  it("phases out South Carolina's deduction", () => {
    // full $15,000 deduction at the $40,000 start, none from $95,000
    expect(determineStateTaxesWithheld("SC", 40000, SINGLE)).toBeCloseTo(
      25000 * 0.0199,
    );
    expect(determineStateTaxesWithheld("SC", 95000, SINGLE)).toBeCloseTo(
      95000 * 0.0521 - 966,
    );
  });
});

describe("Arkansas", () => {
  // net income after the $2,470 deduction → tax under Act 1 of 2026
  it.each([
    [5000, 0],
    [16000, 256],
    [94700, 3136.7],
    [96150, 94 + 0.037 * (96150 - 4700) - 140], // inside the adjustment range
    [150000, 94 + 0.037 * (150000 - 4700)],
  ])("net income $%i", (net, tax) => {
    const actual = determineStateTaxesWithheld("AR", net + 2470, SINGLE);
    expect(Math.abs(actual - tax)).toBeLessThan(10); // the law steps every $100
  });
});

describe("Portland threshold taxes", () => {
  const annual = (income: number, taxClass: TAX_CLASSES) =>
    getLocalWithholding(
      "PORTLAND",
      income / 26,
      income,
      PAY_SCHEDULE.BIWEEKLY,
      26,
      taxClass,
    ).annual;

  it("is zero below the cutoffs", () => {
    expect(annual(100000, SINGLE)).toBe(0);
    expect(annual(200000, MFJ)).toBe(0);
  });

  it("stacks the tiers above the cutoffs", () => {
    // Metro 1% over 132k + PFA 1.5% over 125k + 1.5% over 250k
    expect(annual(300000, SINGLE)).toBeCloseTo(1680 + 2625 + 750);
    expect(
      getLocalMarginalRate(
        "PORTLAND",
        0,
        300000,
        PAY_SCHEDULE.BIWEEKLY,
        SINGLE,
      ),
    ).toBeCloseTo(0.04);
  });
});
