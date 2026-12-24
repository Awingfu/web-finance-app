import { useState, useMemo } from "react";
import {
  Form,
  InputGroup,
  ToggleButton,
  ToggleButtonGroup,
} from "react-bootstrap";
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
  formatChartDollar,
} from "../../src/utils";
import { calcFire } from "../../src/utils/fire_utils";
import type { FireInputs } from "../../src/utils/fire_utils";
import retirementStyles from "../../styles/Retirement.module.scss";
import shared from "../../styles/shared.module.scss";

// ─── Constants ────────────────────────────────────────────────────────────────

const DEFAULT_INPUTS: FireInputs = {
  currentAge: 30,
  currentPortfolio: 25_000,
  annualSpending: 50_000,
  annualSavings: 20_000,
  returnRate: 0.07,
  withdrawalRate: 0.04,
};

type ChartView = "growth" | "sensitivity";

// ─── Variant card definitions ─────────────────────────────────────────────────

const VARIANT_CARDS = [
  {
    key: "lean" as const,
    label: "LeanFIRE",
    description: "On 75% of what you spend now.",
  },
  {
    key: "fire" as const,
    label: "FIRE",
    description: "Spending what you do now.",
  },
  {
    key: "fat" as const,
    label: "FatFIRE",
    description: "On 150% of what you spend now.",
  },
];

// ─── Page ─────────────────────────────────────────────────────────────────────

const FirePage = () => {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();
  const [inputs, setInputs] = useState<FireInputs>(DEFAULT_INPUTS);
  const [chartView, setChartView] = useState<ChartView>("growth");

  const set = (field: keyof FireInputs, raw: string) => {
    setInputs((prev) => ({ ...prev, [field]: parseFloat(raw) || 0 }));
  };

  const result = useMemo(() => calcFire(inputs), [inputs]);

  const {
    milestones,
    fireAges,
    yearlyData,
    sensitivityData,
    impliedIncome,
    currentSavingsRate,
    leanSpending,
    fatSpending,
  } = result;

  const currentSavingsRatePct = Math.round(currentSavingsRate * 100);

  // Portfolio growth chart: show up to the latest milestone age (or at least current age + 35)
  const latestMilestoneAge = Math.max(
    0,
    ...Object.values(fireAges).filter((a): a is number => a !== null),
  );
  const growthChartMaxAge = Math.max(
    latestMilestoneAge,
    inputs.currentAge + 35,
  );

  // Age select options
  const ageOptions = (min: number, max: number) =>
    Array.from({ length: max - min + 1 }, (_, i) => min + i);

  return (
    <div className={retirementStyles.container}>
      <Header titleName="FIRE Calculator" />

      <main className={retirementStyles.main}>
        <h1>FIRE calculator</h1>
        <p>
          FIRE means financial independence, retire early. Find the amount that
          lets you stop working, and when you could reach it.
        </p>
      </main>

      <div className={retirementStyles.content}>
        {/* ── Form ── */}
        <Form className={retirementStyles.form}>
          {/* Your Situation */}
          <h2 className={shared.sectionLabel}>Your situation</h2>
          <Form.Label>Current age</Form.Label>
          <Form.Select
            className="mb-3"
            value={inputs.currentAge}
            onChange={(e) => set("currentAge", e.target.value)}
          >
            {ageOptions(16, 80).map((age) => (
              <option key={age} value={age}>
                {age}
              </option>
            ))}
          </Form.Select>

          {/* Current Portfolio */}
          <h2 className={shared.sectionLabel}>Current portfolio</h2>
          <Form.Label>Current portfolio value</Form.Label>
          <InputGroup className="mb-3">
            <InputGroup.Text>$</InputGroup.Text>
            <Form.Control
              type="number"
              min={0}
              value={inputs.currentPortfolio}
              onChange={(e) => set("currentPortfolio", e.target.value)}
            />
          </InputGroup>

          {/* Annual Finances */}
          <h2 className={shared.sectionLabel}>Annual finances</h2>
          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Annual spending</Form.Label>
              <InputGroup>
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  min={0}
                  value={inputs.annualSpending}
                  onChange={(e) => set("annualSpending", e.target.value)}
                />
              </InputGroup>
            </div>
            <div className={shared.col}>
              <Form.Label>Annual savings</Form.Label>
              <InputGroup>
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  min={0}
                  value={inputs.annualSavings}
                  onChange={(e) => set("annualSavings", e.target.value)}
                />
              </InputGroup>
            </div>
          </div>
          <div className={shared.rateHint}>
            Implied income: {formatDollars(impliedIncome)} · Savings rate:{" "}
            {formatPercent(currentSavingsRate)}
          </div>
          <div className={shared.rateHint}>
            LeanFIRE spending: {formatDollars(leanSpending)} · FatFIRE spending:{" "}
            {formatDollars(fatSpending)}
          </div>

          {/* Growth & Withdrawal */}
          <h2 className={shared.sectionLabel}>Growth and withdrawal</h2>
          <div className={shared.twoCol}>
            <div className={shared.col}>
              <TooltipOnHover
                text="Expected real (after-inflation) annual return. 7% approximates long-run S&P 500 returns after inflation."
                nest={<Form.Label>Real return rate</Form.Label>}
              />
              <InputGroup>
                <Form.Control
                  type="number"
                  min={0}
                  max={30}
                  step={0.1}
                  value={(inputs.returnRate * 100).toFixed(1)}
                  onChange={(e) =>
                    setInputs((prev) => ({
                      ...prev,
                      returnRate: parseFloat(e.target.value) / 100 || 0,
                    }))
                  }
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
              <div className={shared.rateHint}>
                7% ≈ historical S&P 500 after inflation
              </div>
            </div>
            <div className={shared.col}>
              <TooltipOnHover
                text="Safe withdrawal rate — the percentage of your portfolio you withdraw annually in retirement. The classic 4% rule comes from the Trinity Study."
                nest={<Form.Label>Withdrawal rate</Form.Label>}
              />
              <InputGroup>
                <Form.Control
                  type="number"
                  min={1}
                  max={10}
                  step={0.1}
                  value={(inputs.withdrawalRate * 100).toFixed(1)}
                  onChange={(e) =>
                    setInputs((prev) => ({
                      ...prev,
                      withdrawalRate: parseFloat(e.target.value) / 100 || 0.04,
                    }))
                  }
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
              <div className={shared.rateHint}>
                4% rule: withdraw 4% of portfolio/yr — historically survives 30+
                years
              </div>
            </div>
          </div>
        </Form>

        {/* ── Results ── */}
        <div role="region" aria-label="Results" className={shared.results}>
          {fireAges.fire === null ? (
            <ResultHeadline
              label="You need to save"
              value={formatDollars(milestones.fire)}
            >
              At this pace you don&apos;t get there in this projection. Saving
              more or spending less helps twice: it raises your savings and
              lowers the amount you need.
            </ResultHeadline>
          ) : fireAges.fire <= inputs.currentAge ? (
            <ResultHeadline
              label="You need to save"
              value={formatDollars(milestones.fire)}
            >
              You&apos;re already there, so you could stop working now.
            </ResultHeadline>
          ) : (
            <ResultHeadline
              label="You could stop working at age"
              value={fireAges.fire}
            >
              That&apos;s {fireAges.fire - inputs.currentAge}{" "}
              {fireAges.fire - inputs.currentAge === 1 ? "year" : "years"} away,
              once you&apos;ve saved {formatDollars(milestones.fire)}.
            </ResultHeadline>
          )}

          {/* FIRE variant cards — education + milestone in one */}
          <div className={shared.summaryCards}>
            {VARIANT_CARDS.map(({ key, label, description }) => {
              const age = fireAges[key];
              return (
                <div key={key} className={shared.card}>
                  <div className={shared.cardLabel}>{label}</div>
                  <div className={shared.cardValue}>
                    {formatDollars(milestones[key])}
                  </div>
                  <div className={shared.cardSub}>
                    {age !== null ? `Age ${age}. ` : "Not reached. "}
                    {description}
                  </div>
                </div>
              );
            })}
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
                id="chart-growth"
                value="growth"
                variant="outline-primary"
              >
                Portfolio growth
              </ToggleButton>
              <ToggleButton
                id="chart-sensitivity"
                value="sensitivity"
                variant="outline-primary"
              >
                Savings rate impact
              </ToggleButton>
            </ToggleButtonGroup>
          </div>

          {/* Portfolio Growth chart */}
          {chartView === "growth" && (
            <div className={shared.chartWrap}>
              <LazyChart height={320}>
                {({
                  CartesianGrid,
                  Line,
                  LineChart,
                  ReferenceLine,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <LineChart
                    data={yearlyData.filter((d) => d.age <= growthChartMaxAge)}
                    margin={{ top: 10, right: 20, left: 10, bottom: 20 }}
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
                    <YAxis tickFormatter={formatChartDollar} width={60} />
                    <Tooltip
                      formatter={(v: number | undefined) => [
                        formatDollars(v ?? 0),
                        "Portfolio",
                      ]}
                      labelFormatter={(l) => `Age ${l}`}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Line
                      type="monotone"
                      dataKey="portfolio"
                      stroke={CHART.green}
                      strokeWidth={2.5}
                      dot={false}
                    />
                    <ReferenceLine
                      y={milestones.lean}
                      stroke={CHART.ink}
                      strokeDasharray="4 2"
                      label={{
                        value: "LeanFIRE",
                        position: "insideBottomLeft",
                        fontSize: 13,
                      }}
                    />
                    <ReferenceLine
                      y={milestones.fire}
                      stroke={CHART.ink}
                      strokeDasharray="4 2"
                      label={{
                        value: "FIRE",
                        position: "insideBottomLeft",
                        fontSize: 13,
                      }}
                    />
                    <ReferenceLine
                      y={milestones.fat}
                      stroke={CHART.ink}
                      strokeDasharray="4 2"
                      label={{
                        value: "FatFIRE",
                        position: "insideBottomLeft",
                        fontSize: 13,
                      }}
                    />
                  </LineChart>
                )}
              </LazyChart>
            </div>
          )}

          {/* Savings Rate Impact chart */}
          {chartView === "sensitivity" && (
            <div className={shared.chartWrap}>
              <LazyChart height={320}>
                {({
                  CartesianGrid,
                  Line,
                  LineChart,
                  ReferenceLine,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <LineChart
                    data={sensitivityData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 20 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      type="number"
                      dataKey="savingsRate"
                      domain={[5, 85]}
                      ticks={Array.from(
                        new Set([
                          5,
                          15,
                          25,
                          35,
                          45,
                          55,
                          65,
                          75,
                          85,
                          currentSavingsRatePct,
                        ]),
                      ).sort((a, b) => a - b)}
                      tickFormatter={(v) => `${v}%`}
                      label={{
                        value: "Savings rate (%)",
                        position: "insideBottom",
                        offset: -12,
                      }}
                    />
                    <YAxis
                      label={{
                        value: "Years to FIRE",
                        angle: -90,
                        position: "insideLeft",
                        offset: 10,
                      }}
                    />
                    <Tooltip
                      formatter={(v: number | undefined) => [
                        v !== null && v !== undefined ? `${v} yrs` : "N/A",
                        "Years to FIRE",
                      ]}
                      labelFormatter={(l) => `Savings rate: ${l}%`}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Line
                      type="monotone"
                      dataKey="yearsToFire"
                      stroke={CHART.green}
                      strokeWidth={2}
                      dot={false}
                      connectNulls={false}
                    />
                    <ReferenceLine
                      x={currentSavingsRatePct}
                      stroke={CHART.ink}
                      strokeDasharray="4 2"
                      label={{
                        value: "You are here",
                        position: "insideTopLeft",
                        fontSize: 13,
                      }}
                    />
                  </LineChart>
                )}
              </LazyChart>
              <div className={shared.chartNote}>
                Holding income constant — spending less shrinks your FI number
                AND increases savings, compounding the effect.
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default FirePage;
