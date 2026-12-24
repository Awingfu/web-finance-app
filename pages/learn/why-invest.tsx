import { useState, useMemo } from "react";
import {
  Form,
  InputGroup,
  ToggleButton,
  ToggleButtonGroup,
} from "react-bootstrap";
import type { BarShapeProps } from "recharts";
import {
  Footer,
  Header,
  LazyChart,
  ResultHeadline,
  TooltipOnHover,
} from "../../src/components";
import { CHART } from "../../src/utils/chartColors";
import { useChartTooltipProps } from "../../src/utils/ThemeContext";
import {
  formatDollars,
  formatPercent,
  formatStateValue,
  clamp,
  formatChartDollar,
} from "../../src/utils";
import { calcWhyInvest, calcCatchUp } from "../../src/utils/why_invest_utils";
import type { WhyInvestInputs } from "../../src/utils/why_invest_utils";
import retirementStyles from "../../styles/Retirement.module.scss";
import styles from "../../styles/WhyInvest.module.scss";
import shared from "../../styles/shared.module.scss";

// ─── Constants ────────────────────────────────────────────────────────────────

const MARKET_COLOR = CHART.green;
const SAVINGS_COLOR = CHART.blue;
const CONTRIB_COLOR = CHART.gray;
const CATCHUP_COLOR = CHART.orange;

type ChartView = "growth" | "delay" | "catchup";

// ─── Default inputs ────────────────────────────────────────────────────────────

const DEFAULT_INPUTS: WhyInvestInputs = {
  currentAge: 25,
  retirementAge: 65,
  annualSalary: 80000,
  savingsRatePercent: 15,
  startingBalance: 0,
  marketReturnRate: 0.1,
  savingsAccountRate: 0.04,
  inflationEnabled: false,
  inflationRate: 0.03,
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function WhyInvest() {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();

  const [inputs, setInputs] = useState<WhyInvestInputs>(DEFAULT_INPUTS);
  const [chartView, setChartView] = useState<ChartView>("growth");
  const [comparisonAge, setComparisonAge] = useState(
    Math.min(DEFAULT_INPUTS.currentAge + 10, DEFAULT_INPUTS.retirementAge - 1),
  );

  const setField = <K extends keyof WhyInvestInputs>(
    key: K,
    value: WhyInvestInputs[K],
  ) => setInputs((prev) => ({ ...prev, [key]: value }));

  const result = useMemo(() => calcWhyInvest(inputs), [inputs]);

  const annualContrib = result.annualContribution;
  const years = inputs.retirementAge - inputs.currentAge;

  const catchUpSliderMin = 16;
  const catchUpSliderMax = inputs.retirementAge - 1;
  const clampedCompAge = Math.min(
    Math.max(comparisonAge, catchUpSliderMin),
    catchUpSliderMax,
  );
  const catchUp = useMemo(
    () =>
      calcCatchUp(
        inputs,
        clampedCompAge,
        result.yearlyData,
        result.finalMarket,
        annualContrib,
      ),
    [
      inputs,
      clampedCompAge,
      result.yearlyData,
      result.finalMarket,
      annualContrib,
    ],
  );

  const realMarketRate =
    (1 + inputs.marketReturnRate) / (1 + inputs.inflationRate) - 1;
  const realSavingsRate =
    (1 + inputs.savingsAccountRate) / (1 + inputs.inflationRate) - 1;

  return (
    <div className={retirementStyles.container}>
      <Header titleName="Why Invest?" />

      <main className={retirementStyles.main}>
        <h1>Why invest?</h1>
        <p>
          See compounding at work, what waiting costs, and how investing
          compares with a savings account.
        </p>
      </main>

      <div className={retirementStyles.content}>
        {/* ── FORM ─────────────────────────────────────────────────────────── */}
        <Form className={retirementStyles.form}>
          {/* ── Your Situation ── */}
          <h2 className={shared.sectionLabel}>Your situation</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Current age</Form.Label>
              <Form.Select
                className="mb-3"
                value={inputs.currentAge}
                onChange={(e) => {
                  const age = parseInt(e.target.value);
                  setField("currentAge", age);
                  if (inputs.retirementAge <= age) {
                    setField("retirementAge", age + 1);
                  }
                }}
              >
                {Array.from({ length: 65 }, (_, i) => i + 16).map((age) => (
                  <option key={age} value={age}>
                    {age}
                  </option>
                ))}
              </Form.Select>
            </div>
            <div className={shared.col}>
              <Form.Label>Retirement age</Form.Label>
              <Form.Select
                className="mb-3"
                value={inputs.retirementAge}
                onChange={(e) =>
                  setField("retirementAge", parseInt(e.target.value))
                }
              >
                {Array.from(
                  { length: 90 - inputs.currentAge },
                  (_, i) => inputs.currentAge + 1 + i,
                ).map((age) => (
                  <option key={age} value={age}>
                    {age}
                  </option>
                ))}
              </Form.Select>
            </div>
          </div>

          {/* ── Income & Savings ── */}
          <h2 className={shared.sectionLabel}>Income and savings</h2>

          <Form.Label>Annual salary</Form.Label>
          <TooltipOnHover
            text="Your gross annual salary. Used to calculate your annual contribution based on the savings rate below."
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.annualSalary)}
                  onChange={(e) =>
                    setField(
                      "annualSalary",
                      clamp(parseFloat(e.target.value), 0, 10_000_000),
                    )
                  }
                />
                <InputGroup.Text>/ yr</InputGroup.Text>
              </InputGroup>
            }
          />

          <Form.Label>Savings rate</Form.Label>
          <TooltipOnHover
            text="The percentage of your salary you save and invest each year. This drives your annual contribution shown below."
            nest={
              <InputGroup className="mb-1 w-100">
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.savingsRatePercent)}
                  onChange={(e) =>
                    setField(
                      "savingsRatePercent",
                      clamp(parseFloat(e.target.value), 0, 100),
                    )
                  }
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
            }
          />
          <p className={shared.rateHint}>
            Annual contribution: <strong>{formatDollars(annualContrib)}</strong>{" "}
            ({formatPercent(inputs.savingsRatePercent / 100)} &times;{" "}
            {formatDollars(inputs.annualSalary)})
          </p>

          {/* ── Starting Balance ── */}
          <h2 className={shared.sectionLabel}>Starting balance</h2>

          <Form.Label>Current portfolio balance</Form.Label>
          <TooltipOnHover
            text="Any existing savings or investment balance you're starting with today."
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.startingBalance)}
                  onChange={(e) =>
                    setField(
                      "startingBalance",
                      clamp(parseFloat(e.target.value), 0, 100_000_000),
                    )
                  }
                />
              </InputGroup>
            }
          />

          {/* ── Return Assumptions ── */}
          <h2 className={shared.sectionLabel}>Return assumptions</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Market return</Form.Label>
              <TooltipOnHover
                text="Expected average annual return for a diversified market portfolio (e.g., index funds). The S&P 500 has returned ~10% annually over the long run."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        Math.round(inputs.marketReturnRate * 10000) / 100,
                      )}
                      onChange={(e) =>
                        setField(
                          "marketReturnRate",
                          clamp(parseFloat(e.target.value), 0, 50) / 100,
                        )
                      }
                    />
                    <InputGroup.Text>%</InputGroup.Text>
                  </InputGroup>
                }
              />
            </div>
            <div className={shared.col}>
              <Form.Label>Savings / HYSA rate</Form.Label>
              <TooltipOnHover
                text="Expected annual interest rate for a high-yield savings account. Typically 4–5% in recent years."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        Math.round(inputs.savingsAccountRate * 10000) / 100,
                      )}
                      onChange={(e) =>
                        setField(
                          "savingsAccountRate",
                          clamp(parseFloat(e.target.value), 0, 50) / 100,
                        )
                      }
                    />
                    <InputGroup.Text>%</InputGroup.Text>
                  </InputGroup>
                }
              />
            </div>
          </div>

          {/* ── Inflation ── */}
          <h2 className={shared.sectionLabel}>Inflation</h2>

          <Form.Check
            type="switch"
            id="inflation-toggle"
            label="Show in today's dollars (inflation-adjusted)"
            checked={inputs.inflationEnabled}
            onChange={(e) => setField("inflationEnabled", e.target.checked)}
            className="mb-2"
          />

          {inputs.inflationEnabled && (
            <div className={styles.inflationPanel}>
              <Form.Label>Inflation rate</Form.Label>
              <InputGroup className="mb-1 w-100">
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(
                    Math.round(inputs.inflationRate * 10000) / 100,
                  )}
                  onChange={(e) =>
                    setField(
                      "inflationRate",
                      clamp(parseFloat(e.target.value), 0, 20) / 100,
                    )
                  }
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
              <p className={shared.rateHint}>
                Real market rate:{" "}
                <strong>{formatPercent(realMarketRate)}</strong>
                {" · "}Real savings rate:{" "}
                <strong>{formatPercent(realSavingsRate)}</strong>
              </p>
            </div>
          )}
        </Form>

        {/* ── RESULTS ──────────────────────────────────────────────────────── */}
        <div role="region" aria-label="Results" className={shared.results}>
          {/* Key insight alert */}
          <ResultHeadline
            label={
              result.investingAdvantage >= 0
                ? "Investing instead of saving leaves you with"
                : "Saving instead of investing leaves you with"
            }
            value={formatDollars(Math.abs(result.investingAdvantage))}
          >
            more at age {inputs.retirementAge}. Investing grows the money you
            put in to {result.marketMultiplier.toFixed(1)}&times; its size
            {inputs.inflationEnabled ? ", after inflation" : ""}.
          </ResultHeadline>

          {/* Summary cards */}
          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Annual contribution</div>
              <div className={shared.cardValue}>
                {formatDollars(annualContrib)}
              </div>
              <div className={shared.cardSub}>
                {formatPercent(inputs.savingsRatePercent / 100)} of salary over{" "}
                {years} yrs
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                <span
                  className={shared.swatch}
                  style={{ background: MARKET_COLOR }}
                />
                <span>Market portfolio at {inputs.retirementAge}</span>
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalMarket)}
              </div>
              <div className={shared.cardSub}>
                {formatPercent(inputs.marketReturnRate)} annual return
                {inputs.inflationEnabled ? " nominal" : ""}
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                <span
                  className={shared.swatch}
                  style={{ background: SAVINGS_COLOR }}
                />
                <span>Savings account at {inputs.retirementAge}</span>
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalSavings)}
              </div>
              <div className={shared.cardSub}>
                {formatPercent(inputs.savingsAccountRate)} annual rate
                {inputs.inflationEnabled ? " nominal" : ""}
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Investing advantage</div>
              <div className={shared.cardValue}>
                {formatDollars(result.investingAdvantage)}
              </div>
              <div className={shared.cardSub}>Market minus savings account</div>
            </div>
          </div>

          {/* Chart toggle */}
          <div className={shared.chartToggle}>
            <ToggleButtonGroup
              type="radio"
              name="chartView"
              value={chartView}
              onChange={(v: ChartView) => setChartView(v)}
            >
              <ToggleButton
                id="view-growth"
                value="growth"
                variant="outline-primary"
              >
                Growth over time
              </ToggleButton>
              <ToggleButton
                id="view-delay"
                value="delay"
                variant="outline-primary"
              >
                Cost of waiting
              </ToggleButton>
              <ToggleButton
                id="view-catchup"
                value="catchup"
                variant="outline-primary"
              >
                Catch-up calculator
              </ToggleButton>
            </ToggleButtonGroup>
          </div>

          {/* Chart 1 — Growth Over Time */}
          {chartView === "growth" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                Portfolio growth over time
                {inputs.inflationEnabled && (
                  <span className="text-muted fs-6 fw-normal">
                    {" "}
                    (in today&apos;s dollars)
                  </span>
                )}
              </h2>
              <LazyChart height={380}>
                {({
                  CartesianGrid,
                  Legend,
                  Line,
                  LineChart,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <LineChart
                    data={result.yearlyData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 24 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="age"
                      label={{
                        value: "Age",
                        position: "insideBottom",
                        offset: -12,
                      }}
                    />
                    <YAxis tickFormatter={formatChartDollar} width={65} />
                    <Tooltip
                      formatter={(
                        value: number | undefined,
                        name: string | undefined,
                      ) => [formatDollars(value ?? 0), name ?? ""]}
                      labelFormatter={(age) => `Age ${age}`}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      itemSorter={null}
                      wrapperStyle={{ paddingBottom: 12 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="market"
                      name="Market portfolio"
                      stroke={MARKET_COLOR}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="savings"
                      name="Savings account"
                      stroke={SAVINGS_COLOR}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="contributions"
                      name="Contributions only"
                      stroke={CONTRIB_COLOR}
                      strokeWidth={1.5}
                      strokeDasharray="5 3"
                      dot={false}
                    />
                  </LineChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                The gap between the colored lines and the dashed gray line are
                gains from compounding.
                {inputs.inflationEnabled &&
                  " All values adjusted for inflation."}
              </p>
            </div>
          )}

          {/* Chart 3 — Catch-Up Calculator */}
          {chartView === "catchup" && (
            <div className={shared.chartWrap}>
              {/* Age slider */}
              <div className={styles.catchUpSlider}>
                <div className={styles.catchUpAgeDisplay}>
                  <Form.Label className="mb-0">
                    Compare: if someone starts investing at age
                  </Form.Label>
                  <span className={styles.catchUpAgeBadge}>
                    {clampedCompAge}
                  </span>
                </div>
                <Form.Range
                  min={catchUpSliderMin}
                  max={catchUpSliderMax}
                  value={clampedCompAge}
                  onChange={(e) => setComparisonAge(parseInt(e.target.value))}
                />
                <div className="d-flex justify-content-between">
                  <small className="text-muted">{catchUpSliderMin}</small>
                  <small className="text-muted">{catchUpSliderMax}</small>
                </div>
              </div>

              {/* Summary cards */}
              <div className={shared.summaryCards}>
                <div className={shared.card}>
                  <div className={shared.cardLabel}>Required contribution</div>
                  <div className={shared.cardValue}>
                    {formatDollars(catchUp.catchUpContrib)}/yr
                  </div>
                  <div className={shared.cardSub}>
                    starting age {clampedCompAge} →{" "}
                    {formatDollars(result.finalMarket)} at{" "}
                    {inputs.retirementAge}
                  </div>
                </div>
                <div className={shared.card}>
                  <div className={shared.cardLabel}>vs your contribution</div>
                  <div className={shared.cardValue}>
                    {catchUp.diffPerYear > 0 ? "+" : ""}
                    {formatDollars(catchUp.diffPerYear)}/yr
                  </div>
                  <div className={shared.cardSub}>
                    {catchUp.diffPerYear > 0
                      ? "more needed per year"
                      : catchUp.diffPerYear < 0
                        ? "less needed per year"
                        : "same as your plan"}
                  </div>
                </div>
                <div className={shared.card}>
                  <div className={shared.cardLabel}>
                    Total extra contributed
                  </div>
                  <div className={shared.cardValue}>
                    {catchUp.catchUpTotalContrib > catchUp.userTotalContrib
                      ? "+"
                      : ""}
                    {formatDollars(
                      catchUp.catchUpTotalContrib - catchUp.userTotalContrib,
                    )}
                  </div>
                  <div className={shared.cardSub}>
                    {catchUp.catchUpTotalContrib > catchUp.userTotalContrib
                      ? "extra out-of-pocket"
                      : "less out-of-pocket"}
                  </div>
                </div>
              </div>

              {/* Line chart */}
              <h2 className={shared.chartTitle}>
                Investment growth to age {inputs.retirementAge}
                {inputs.inflationEnabled && (
                  <span className="text-muted fs-6 fw-normal">
                    {" "}
                    (in today&apos;s dollars)
                  </span>
                )}
              </h2>
              <LazyChart height={340}>
                {({
                  CartesianGrid,
                  Legend,
                  Line,
                  LineChart,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <LineChart
                    data={catchUp.catchUpData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 24 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="age"
                      label={{
                        value: "Age",
                        position: "insideBottom",
                        offset: -12,
                      }}
                    />
                    <YAxis tickFormatter={formatChartDollar} width={65} />
                    <Tooltip
                      formatter={(
                        value: number | undefined,
                        name: string | undefined,
                      ) => [formatDollars(value ?? 0), name ?? ""]}
                      labelFormatter={(age) => `Age ${age}`}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      itemSorter={null}
                      wrapperStyle={{ paddingBottom: 12 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="userPath"
                      name={`Your path (age ${inputs.currentAge}, ${formatDollars(annualContrib)}/yr)`}
                      stroke={MARKET_COLOR}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="catchUpPath"
                      name={`Age ${clampedCompAge} path (${formatDollars(catchUp.catchUpContrib)}/yr)`}
                      stroke={CATCHUP_COLOR}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                  </LineChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                Both paths reach the same value (
                {formatDollars(result.finalMarket)}) at age{" "}
                {inputs.retirementAge}. Starting{" "}
                {clampedCompAge > inputs.currentAge
                  ? `${clampedCompAge - inputs.currentAge} years later`
                  : clampedCompAge < inputs.currentAge
                    ? `${inputs.currentAge - clampedCompAge} years earlier`
                    : "at the same age"}{" "}
                {clampedCompAge !== inputs.currentAge &&
                  `requires ${formatDollars(Math.abs(catchUp.diffPerYear))}/yr ${catchUp.diffPerYear > 0 ? "more" : "less"}.`}
              </p>
            </div>
          )}

          {/* Chart 2 — Cost of Waiting */}
          {chartView === "delay" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                Cost of waiting — final balance at age {inputs.retirementAge}
              </h2>
              <LazyChart height={380}>
                {({
                  Bar,
                  BarChart,
                  CartesianGrid,
                  Legend,
                  Rectangle,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <BarChart
                    data={result.delayData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 24 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="startAge"
                      label={{
                        value: "Age you start investing",
                        position: "insideBottom",
                        offset: -12,
                      }}
                    />
                    <YAxis tickFormatter={formatChartDollar} width={65} />
                    <Tooltip
                      formatter={(
                        value: number | undefined,
                        name: string | undefined,
                      ) => [formatDollars(value ?? 0), name ?? ""]}
                      labelFormatter={(age) => `Start age: ${age}`}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                      itemStyle={tooltipLabelStyle}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      itemSorter={null}
                      wrapperStyle={{ paddingBottom: 12 }}
                    />
                    <Bar
                      dataKey="market"
                      name="Market portfolio"
                      fill={MARKET_COLOR}
                      shape={(props: BarShapeProps) => {
                        const entry = result.delayData[props.index];
                        return (
                          <Rectangle
                            {...props}
                            fill={MARKET_COLOR}
                            fillOpacity={entry?.isCurrent ? 1 : 0.5}
                          />
                        );
                      }}
                    />
                    <Bar
                      dataKey="savings"
                      name="Savings account"
                      fill={SAVINGS_COLOR}
                      shape={(props: BarShapeProps) => {
                        const entry = result.delayData[props.index];
                        return (
                          <Rectangle
                            {...props}
                            fill={SAVINGS_COLOR}
                            fillOpacity={entry?.isCurrent ? 1 : 0.5}
                          />
                        );
                      }}
                    />
                  </BarChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                {inputs.startingBalance > 0
                  ? `Current portfolio (${formatDollars(inputs.startingBalance)}) compounds to retirement in all scenarios.`
                  : "All scenarios start from $0."}{" "}
                Solid bars = your current age ({inputs.currentAge}). Each
                scenario invests {formatDollars(annualContrib)}/yr until age{" "}
                {inputs.retirementAge}.
              </p>
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}
