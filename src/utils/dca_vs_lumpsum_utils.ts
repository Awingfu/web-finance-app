/**
 * DCA vs Lump Sum — investment strategy comparison
 *
 * Compares dollar-cost averaging (investing periodically) against investing a
 * lump sum immediately. Money not yet invested sits in a savings account (HYSA)
 * earning interest. Supports bullish, bearish, and volatile market scenarios.
 */

export type MarketScenario = "bull" | "bear" | "volatile" | "flat";

export interface DcaInputs {
  totalAmount: number; // total money available to invest
  investmentHorizonYears: number; // how many years until we care about the final value
  dcaMonths: number; // how many months to spread DCA over (1 = lump sum equivalent)
  marketReturnRate: number; // nominal annual market return (e.g. 0.10)
  savingsAccountRate: number; // HYSA annual rate for uninvested cash
  scenario: MarketScenario;
  scenarioIntensity: number; // 0–1: how extreme the scenario path is (0 = flat, 1 = max)
}

export interface MonthlyDataPoint {
  month: number;
  dcaPortfolio: number; // invested balance for DCA
  dcaCash: number; // cash still in HYSA for DCA
  dcaTotal: number; // dcaPortfolio + dcaCash
  lumpSumPortfolio: number; // invested balance for lump sum
  invested: number; // cumulative amount invested in DCA so far
}

export interface DcaResult {
  monthlyData: MonthlyDataPoint[];
  finalDcaTotal: number;
  finalLumpSum: number;
  dcaVsLumpSumDiff: number; // finalDcaTotal - finalLumpSum (+ve = DCA wins)
  dcaWins: boolean;
  isTie: boolean; // less than a cent apart
  totalContributed: number;
  monthlyInstallment: number;
  averageBuyPrice: number; // dollars invested ÷ shares bought (price index)
  lumpSumBuyPrice: number; // price index at month 0
  avgCostAdvantage: number; // lumpSumBuyPrice - averageBuyPrice (+ = DCA got cheaper avg)
  scenarioLabel: string;
  monthlyReturns: number[]; // actual monthly return rates used
}

/** How far each scenario swings from the average pace at full intensity. */
const SCENARIO_SWING = { bull: 1, bear: 4, volatile: 3, flat: 0 };

/**
 * Slowest and fastest annualized pace of a scenario. Growth compounds, so the
 * pace is scaled on a log basis: a pace of 0 is flat, 1 is the average return.
 */
export function scenarioAnnualRange(
  scenario: MarketScenario,
  intensity: number,
  marketReturnRate: number,
): { low: number; high: number } {
  const swing = SCENARIO_SWING[scenario] * intensity;
  return {
    low: Math.pow(1 + marketReturnRate, 1 - swing) - 1,
    high: Math.pow(1 + marketReturnRate, 1 + swing) - 1,
  };
}

/**
 * Build monthly returns for a scenario. Every scenario compounds to exactly
 * `marketReturnRate` a year over the whole period; only the path differs.
 */
function buildMonthlyReturns(inputs: DcaInputs, totalMonths: number): number[] {
  const { scenario, marketReturnRate, scenarioIntensity } = inputs;
  const swing = SCENARIO_SWING[scenario] * scenarioIntensity;

  const deviations = Array.from({ length: totalMonths }, (_, i) => {
    const t = i / Math.max(totalMonths - 1, 1); // 0 → 1
    switch (scenario) {
      case "bull":
        return swing * (2 * t - 1); // slow → fast
      case "bear":
        return -swing * Math.cos(Math.PI * t); // falling → recovering
      case "volatile":
        return i % 2 === 0 ? swing : -swing;
      default:
        return 0;
    }
  });
  const mean = deviations.reduce((sum, d) => sum + d, 0) / totalMonths;

  return deviations.map(
    (d) => Math.pow(1 + marketReturnRate, (1 + d - mean) / 12) - 1,
  );
}

const SCENARIO_LABELS: Record<MarketScenario, string> = {
  bull: "Bull market (steady climb)",
  bear: "Bear then bull (V-shape)",
  volatile: "Volatile (alternating swings)",
  flat: "Flat / average",
};

export function calcDcaVsLumpSum(inputs: DcaInputs): DcaResult {
  const { totalAmount, savingsAccountRate } = inputs;

  const totalMonths = Math.max(
    1,
    Math.round(inputs.investmentHorizonYears * 12),
  );
  const dcaMonths = Math.min(Math.max(1, inputs.dcaMonths), totalMonths);
  const monthlyInstallment = totalAmount / dcaMonths;
  const monthlySavingsRate = Math.pow(1 + savingsAccountRate, 1 / 12) - 1;
  const monthlyReturns = buildMonthlyReturns(inputs, totalMonths);

  const lumpSumBuyPrice = 100;
  let price = lumpSumBuyPrice;
  let dcaPortfolio = 0;
  let dcaCash = totalAmount; // starts in the HYSA
  let lumpSumPortfolio = totalAmount;
  let invested = 0;
  let sharesBought = 0;

  const monthlyData: MonthlyDataPoint[] = [];

  // Month 0 is today: the lump sum and the first DCA installment both go in now.
  for (let month = 0; month <= totalMonths; month++) {
    if (month > 0) {
      const growth = 1 + monthlyReturns[month - 1];
      price *= growth;
      dcaPortfolio *= growth;
      lumpSumPortfolio *= growth;
      dcaCash *= 1 + monthlySavingsRate;
    }

    if (month < dcaMonths) {
      // The last installment also invests the interest earned while waiting
      const installment =
        month === dcaMonths - 1 ? dcaCash : monthlyInstallment;
      dcaCash -= installment;
      dcaPortfolio += installment;
      invested += installment;
      sharesBought += installment / price;
    }

    monthlyData.push({
      month,
      dcaPortfolio,
      dcaCash,
      dcaTotal: dcaPortfolio + dcaCash,
      lumpSumPortfolio,
      invested,
    });
  }

  const averageBuyPrice = invested / sharesBought;
  const dcaVsLumpSumDiff = dcaPortfolio - lumpSumPortfolio;
  const isTie = Math.abs(dcaVsLumpSumDiff) < 0.005;

  return {
    monthlyData,
    finalDcaTotal: dcaPortfolio,
    finalLumpSum: lumpSumPortfolio,
    dcaVsLumpSumDiff,
    dcaWins: !isTie && dcaVsLumpSumDiff > 0,
    isTie,
    totalContributed: totalAmount,
    monthlyInstallment,
    averageBuyPrice,
    lumpSumBuyPrice,
    avgCostAdvantage: lumpSumBuyPrice - averageBuyPrice,
    scenarioLabel: SCENARIO_LABELS[inputs.scenario],
    monthlyReturns,
  };
}
