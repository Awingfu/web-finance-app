import { describe, it, expect } from "vitest";
import {
  calcDcaVsLumpSum,
  type DcaInputs,
  type MarketScenario,
} from "../dca_vs_lumpsum_utils";

const base: DcaInputs = {
  totalAmount: 50000,
  investmentHorizonYears: 10,
  dcaMonths: 12,
  marketReturnRate: 0.1,
  savingsAccountRate: 0.045,
  scenario: "flat",
  scenarioIntensity: 0.6,
};
const scenarios: MarketScenario[] = ["bull", "bear", "volatile", "flat"];

describe("calcDcaVsLumpSum", () => {
  it.each(scenarios)("%s: every path compounds to the chosen return", (s) => {
    for (const scenarioIntensity of [0.05, 0.6, 1]) {
      const r = calcDcaVsLumpSum({ ...base, scenario: s, scenarioIntensity });
      expect(r.finalLumpSum).toBeCloseTo(50000 * Math.pow(1.1, 10), 4);
    }
  });

  it.each(scenarios)("%s: DCA over 1 month is a lump sum", (s) => {
    const r = calcDcaVsLumpSum({ ...base, scenario: s, dcaMonths: 1 });
    expect(r.finalDcaTotal).toBeCloseTo(r.finalLumpSum, 6);
    expect(r.isTie).toBe(true);
    expect(r.dcaWins).toBe(false);
  });

  it("matches a hand calculation for two installments", () => {
    const r = calcDcaVsLumpSum({
      ...base,
      investmentHorizonYears: 1,
      dcaMonths: 2,
    });
    const market = Math.pow(1.1, 1 / 12);
    const savings = Math.pow(1.045, 1 / 12);
    expect(r.finalDcaTotal).toBeCloseTo(
      25000 * 1.1 + 25000 * savings * Math.pow(market, 11),
      6,
    );
  });

  it("invests all cash, including interest, by the last installment", () => {
    const { monthlyData } = calcDcaVsLumpSum(base);
    expect(monthlyData[10].dcaCash).toBeGreaterThan(0);
    expect(monthlyData[11].dcaCash).toBe(0);
    expect(monthlyData[11].invested).toBeGreaterThan(50000);
  });

  it("without interest, DCA wins exactly when its average price is lower", () => {
    for (const scenario of scenarios) {
      const r = calcDcaVsLumpSum({ ...base, scenario, savingsAccountRate: 0 });
      expect(r.finalLumpSum / r.finalDcaTotal).toBeCloseTo(
        r.averageBuyPrice / r.lumpSumBuyPrice,
        8,
      );
    }
  });

  it("lump sum wins a steady rise and DCA wins when the market falls first", () => {
    expect(calcDcaVsLumpSum(base).dcaWins).toBe(false);
    expect(calcDcaVsLumpSum({ ...base, scenario: "bear" }).dcaWins).toBe(true);
  });

  it("never spreads purchases past the horizon", () => {
    const r = calcDcaVsLumpSum({
      ...base,
      investmentHorizonYears: 1,
      dcaMonths: 24,
    });
    expect(r.monthlyData).toHaveLength(13);
    expect(r.monthlyInstallment).toBeCloseTo(50000 / 12);
  });
});
