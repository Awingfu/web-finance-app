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
import {
  calcDcaVsLumpSum,
  scenarioAnnualRange,
  type DcaInputs,
  type MarketScenario,
} from "../../src/utils/dca_vs_lumpsum_utils";
import retirementStyles from "../../styles/Retirement.module.scss";
import shared from "../../styles/shared.module.scss";
import styles from "../../styles/DcaVsLumpSum.module.scss";

// ─── Constants ────────────────────────────────────────────────────────────────

const DCA_COLOR = CHART.blue;
const LUMP_COLOR = CHART.green;
const CASH_COLOR = CHART.gray;

const formatMonth = (m: number) =>
  m >= 24 ? `${parseFloat((m / 12).toFixed(1))}yr` : `${m}mo`;

type ChartView = "growth" | "breakdown" | "pricepath";

// ─── Scenario definitions ─────────────────────────────────────────────────────

const SCENARIOS: {
  value: MarketScenario;
  label: string;
  icon: string;
  hint: string; // static card tooltip
}[] = [
  {
    value: "bull",
    label: "Bull market",
    icon: "📈",
    hint: "Market gains momentum — starts slow, accelerates over time",
  },
  {
    value: "bear",
    label: "Bear then bull",
    icon: "📉",
    hint: "Market falls at first, then recovers — DCA buys cheaper shares on the way down",
  },
  {
    value: "volatile",
    label: "Volatile",
    icon: "🎢",
    hint: "Alternating up/down months — DCA buys more shares in the low months, but waiting in cash still costs growth",
  },
  {
    value: "flat",
    label: "Flat / average",
    icon: "➡",
    hint: "Consistent average return every month — no path effects, only HYSA offset matters",
  },
];

// ─── Default inputs ────────────────────────────────────────────────────────────

const DEFAULT_INPUTS: DcaInputs = {
  totalAmount: 50000,
  investmentHorizonYears: 10,
  dcaMonths: 12,
  marketReturnRate: 0.1,
  savingsAccountRate: 0.045,
  scenario: "flat",
  scenarioIntensity: 0.6,
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function intensityLabel(i: number): string {
  if (i < 0.25) return "Mild";
  if (i < 0.5) return "Moderate";
  if (i < 0.75) return "Strong";
  return "Extreme";
}

/** Plain-English description of what the scenario is doing at a given intensity. */
function scenarioDescription(
  scenario: MarketScenario,
  intensity: number,
  marketReturnRate: number,
): string {
  if (scenario === "flat")
    return "Consistent average return every month — path doesn't affect either strategy.";

  const range = scenarioAnnualRange(scenario, intensity, marketReturnRate);
  const low = formatPercent(range.low);
  const high = formatPercent(range.high);

  switch (scenario) {
    case "bull":
      return `Market starts slow (≈${low}/yr) and speeds up to ≈${high}/yr by the end. Waiting in cash costs less during a slow start.`;
    case "bear":
      return `The market starts at a pace of about ${low} a year and ends at about ${high}. When it falls first, DCA buys on the way down and lowers its average cost.`;
    case "volatile":
      return `Months alternate between a pace of ≈${high}/yr and ≈${low}/yr. DCA buys more shares in the low months, but the market still rises overall while its cash waits.`;
    default:
      return "";
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function DcaVsLumpSum() {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();

  const [inputs, setInputs] = useState<DcaInputs>(DEFAULT_INPUTS);
  const [chartView, setChartView] = useState<ChartView>("growth");

  const setField = <K extends keyof DcaInputs>(key: K, value: DcaInputs[K]) =>
    setInputs((prev) => ({ ...prev, [key]: value }));

  const result = useMemo(() => calcDcaVsLumpSum(inputs), [inputs]);

  const horizonMonths = inputs.investmentHorizonYears * 12;
  const dcaWins = result.dcaWins;
  const maxDcaMonths = Math.min(horizonMonths, 60);
  const winner = dcaWins ? "Dollar-cost averaging" : "A lump sum";

  const currentScenarioDesc = useMemo(
    () =>
      scenarioDescription(
        inputs.scenario,
        inputs.scenarioIntensity,
        inputs.marketReturnRate,
      ),
    [inputs.scenario, inputs.scenarioIntensity, inputs.marketReturnRate],
  );

  // Downsample monthly data for charts (max ~120 points)
  const chartData = useMemo(() => {
    const data = result.monthlyData;
    if (data.length <= 120) return data;
    const step = Math.ceil(data.length / 120);
    return data.filter((_, i) => i % step === 0 || i === data.length - 1);
  }, [result.monthlyData]);

  // Price path data (normalised to 100 at month 0)
  const pricePath = useMemo(() => {
    const path = [{ month: 0, price: 100 }];
    for (const monthlyReturn of result.monthlyReturns) {
      const last = path[path.length - 1];
      path.push({
        month: last.month + 1,
        price: last.price * (1 + monthlyReturn),
      });
    }
    return path;
  }, [result.monthlyReturns]);

  const barData = [
    { name: "DCA", value: result.finalDcaTotal, fill: DCA_COLOR },
    { name: "Lump sum", value: result.finalLumpSum, fill: LUMP_COLOR },
  ];

  return (
    <div className={retirementStyles.container}>
      <Header titleName="DCA vs Lump Sum" />

      <main className={retirementStyles.main}>
        <h1>Dollar-cost averaging or a lump sum?</h1>
        <p>
          Say you have a windfall to invest. See whether it does better invested{" "}
          <strong>all at once</strong> (a lump sum) or{" "}
          <strong>spread out over time</strong> (dollar-cost averaging, or DCA),
          with the rest earning interest until it&apos;s invested.
        </p>
      </main>

      <div className={retirementStyles.content}>
        {/* ── FORM ─────────────────────────────────────────────────────────── */}
        <Form className={retirementStyles.form}>
          {/* ── Money Available ── */}
          <h2 className={shared.sectionLabel}>Your money</h2>

          <Form.Label>Total amount to invest</Form.Label>
          <TooltipOnHover
            text="The total lump sum you have available to invest, e.g. a bonus, inheritance, or accumulated savings."
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.totalAmount)}
                  onChange={(e) =>
                    setField(
                      "totalAmount",
                      clamp(parseFloat(e.target.value), 1, 100_000_000),
                    )
                  }
                />
              </InputGroup>
            }
          />

          <Form.Label>Investment horizon</Form.Label>
          <TooltipOnHover
            text="How many years you plan to stay invested. The final portfolio value is measured at this point."
            nest={
              <InputGroup className="mb-3 w-100">
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.investmentHorizonYears)}
                  onChange={(e) => {
                    const years = clamp(parseInt(e.target.value), 1, 40);
                    setInputs((prev) => ({
                      ...prev,
                      investmentHorizonYears: years,
                      dcaMonths: Math.min(prev.dcaMonths, years * 12),
                    }));
                  }}
                />
                <InputGroup.Text>years</InputGroup.Text>
              </InputGroup>
            }
          />

          {/* ── DCA Schedule ── */}
          <h2 className={shared.sectionLabel}>DCA schedule</h2>

          <div className={styles.dcaSlider}>
            <div className={styles.dcaMonthDisplay}>
              <Form.Label className="mb-0">Spread investments over</Form.Label>
              <span className={styles.dcaMonthBadge}>{inputs.dcaMonths}</span>
              <Form.Label className="mb-0">months</Form.Label>
            </div>
            <Form.Range
              min={1}
              max={maxDcaMonths}
              value={inputs.dcaMonths}
              onChange={(e) => setField("dcaMonths", parseInt(e.target.value))}
            />
            <div className="d-flex justify-content-between">
              <small className="text-muted">1 mo (= lump sum)</small>
              <small className="text-muted">{maxDcaMonths} mo</small>
            </div>
          </div>

          <p className={shared.rateHint}>
            Monthly installment:{" "}
            <strong>{formatDollars(result.monthlyInstallment)}</strong> — cash
            not yet invested earns{" "}
            {parseFloat((inputs.savingsAccountRate * 100).toFixed(2))}% in a
            HYSA
          </p>

          {/* ── Return Assumptions ── */}
          <h2 className={shared.sectionLabel}>Return assumptions</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Market return</Form.Label>
              <TooltipOnHover
                text="Expected average annual return for the invested portfolio (e.g. a broad index fund). The S&P 500 has averaged ~10% annually over the long run. Scenarios swing around this rate."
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
                text="Annual interest rate for cash sitting in a high-yield savings account while waiting to be invested (DCA only)."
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
                          clamp(parseFloat(e.target.value), 0, 20) / 100,
                        )
                      }
                    />
                    <InputGroup.Text>%</InputGroup.Text>
                  </InputGroup>
                }
              />
            </div>
          </div>

          {/* ── Market Scenario ── */}
          <h2 className={shared.sectionLabel}>Market scenario</h2>

          <div className={styles.scenarioGrid}>
            {SCENARIOS.map((s) => (
              <div key={s.value}>
                <TooltipOnHover
                  text={s.hint}
                  nest={
                    <div
                      className={
                        inputs.scenario === s.value
                          ? styles.scenarioCardActive
                          : styles.scenarioCard
                      }
                      onClick={() => setField("scenario", s.value)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ")
                          setField("scenario", s.value);
                      }}
                    >
                      <div className={styles.scenarioIcon}>{s.icon}</div>
                      <div>{s.label}</div>
                    </div>
                  }
                />
              </div>
            ))}
          </div>

          {/* Intensity slider — hidden for flat */}
          {inputs.scenario !== "flat" && (
            <>
              <div className={styles.dcaSlider} style={{ marginTop: "1rem" }}>
                <div className={styles.dcaMonthDisplay}>
                  <Form.Label className="mb-0">Scenario intensity</Form.Label>
                  <span className={styles.dcaMonthBadge}>
                    {intensityLabel(inputs.scenarioIntensity)}
                  </span>
                </div>
                <Form.Range
                  min={5}
                  max={100}
                  step={5}
                  value={Math.round(inputs.scenarioIntensity * 100)}
                  onChange={(e) =>
                    setField(
                      "scenarioIntensity",
                      parseInt(e.target.value) / 100,
                    )
                  }
                />
                <div className="d-flex justify-content-between">
                  <small className="text-muted">Mild</small>
                  <small className="text-muted">Extreme</small>
                </div>
              </div>
              <p className={shared.rateHint}>{currentScenarioDesc}</p>
            </>
          )}
        </Form>

        {/* ── RESULTS ──────────────────────────────────────────────────────── */}
        <div role="region" aria-label="Results" className={shared.results}>
          {/* Key insight alert */}
          <ResultHeadline
            label={
              result.isTie
                ? "It's a tie. Both end up with"
                : `${winner} wins by`
            }
            value={formatDollars(
              result.isTie
                ? result.finalLumpSum
                : Math.abs(result.dcaVsLumpSumDiff),
            )}
          >
            {result.isTie
              ? null
              : !dcaWins
                ? "Being fully invested from day one earned more than waiting in cash."
                : result.avgCostAdvantage > 0
                  ? "Buying at a lower average price, plus interest on waiting cash, more than made up for the time out of the market."
                  : "Interest on waiting cash beat the market while DCA was still buying in."}
          </ResultHeadline>

          {/* Summary cards */}
          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                <span
                  className={shared.swatch}
                  style={{ background: DCA_COLOR }}
                />
                <span>DCA final value</span>
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalDcaTotal)}
              </div>
              <div className={shared.cardSub}>
                over {inputs.dcaMonths} months at{" "}
                {formatDollars(result.monthlyInstallment)}/mo
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                <span
                  className={shared.swatch}
                  style={{ background: LUMP_COLOR }}
                />
                <span>Lump sum final value</span>
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalLumpSum)}
              </div>
              <div className={shared.cardSub}>invested all at once</div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                {result.isTie
                  ? "Difference"
                  : dcaWins
                    ? "DCA advantage"
                    : "Lump sum advantage"}
              </div>
              <div className={shared.cardValue}>
                {formatDollars(Math.abs(result.dcaVsLumpSumDiff))}
              </div>
              <div className={shared.cardSub}>
                {formatPercent(
                  Math.abs(result.dcaVsLumpSumDiff) / result.totalContributed,
                )}{" "}
                of total invested
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>DCA avg buy price</div>
              <div className={shared.cardValue}>
                {result.averageBuyPrice.toFixed(1)}
              </div>
              <div className={shared.cardSub}>
                vs {result.lumpSumBuyPrice.toFixed(1)} for lump sum (index
                starts at 100)
              </div>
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
                Portfolio growth
              </ToggleButton>
              <ToggleButton
                id="view-breakdown"
                value="breakdown"
                variant="outline-primary"
              >
                Final comparison
              </ToggleButton>
              <ToggleButton
                id="view-pricepath"
                value="pricepath"
                variant="outline-primary"
              >
                Market path
              </ToggleButton>
            </ToggleButtonGroup>
          </div>

          {/* Chart 1 — Portfolio Growth Over Time */}
          {chartView === "growth" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>Portfolio value over time</h2>
              <p className="text-muted">
                DCA total includes cash still in HYSA
              </p>
              <LazyChart height={380}>
                {({
                  CartesianGrid,
                  Legend,
                  Line,
                  LineChart,
                  ReferenceLine,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <LineChart
                    data={chartData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 24 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="month"
                      type="number"
                      domain={[0, horizonMonths]}
                      tickFormatter={formatMonth}
                      label={{
                        value: "Time",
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
                      labelFormatter={(m) =>
                        `Month ${m} (${formatMonth(m as number)})`
                      }
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      itemSorter={null}
                      wrapperStyle={{ paddingBottom: 12 }}
                    />
                    {inputs.dcaMonths > 1 && (
                      <ReferenceLine
                        x={inputs.dcaMonths - 1}
                        stroke={DCA_COLOR}
                        strokeDasharray="4 3"
                        label={{
                          value: "DCA complete",
                          position: "insideTopLeft",
                          fontSize: 11,
                        }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="dcaTotal"
                      name="DCA (invested + HYSA cash)"
                      stroke={DCA_COLOR}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="lumpSumPortfolio"
                      name="Lump sum"
                      stroke={LUMP_COLOR}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="dcaCash"
                      name="DCA uninvested cash (HYSA)"
                      stroke={CASH_COLOR}
                      strokeWidth={1.5}
                      strokeDasharray="5 3"
                      dot={false}
                    />
                  </LineChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                The dashed gray line shows cash still in the HYSA waiting to be
                deployed. The last installment goes in at month{" "}
                {inputs.dcaMonths - 1}. After that both strategies are fully
                invested and grow at the same rate.
              </p>
            </div>
          )}

          {/* Chart 2 — Final Value Comparison */}
          {chartView === "breakdown" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                Final portfolio value at {inputs.investmentHorizonYears} years
              </h2>
              <LazyChart height={280}>
                {({
                  Bar,
                  BarChart,
                  CartesianGrid,
                  Rectangle,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <BarChart
                    data={barData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 10 }}
                    barCategoryGap="35%"
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="name" />
                    <YAxis tickFormatter={formatChartDollar} width={65} />
                    <Tooltip
                      formatter={(
                        value: number | undefined,
                        name: string | undefined,
                      ) => [formatDollars(value ?? 0), name ?? ""]}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Bar
                      dataKey="value"
                      name="Final value"
                      isAnimationActive={false}
                      shape={(props: BarShapeProps) => (
                        <Rectangle
                          {...props}
                          fill={barData[props.index]?.fill ?? CHART.gray}
                          radius={4}
                        />
                      )}
                    />
                  </BarChart>
                )}
              </LazyChart>

              {/* Breakdown table */}
              <div className="mt-3">
                <table className="table">
                  <thead>
                    <tr>
                      <th></th>
                      <th>DCA</th>
                      <th>Lump sum</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Total invested</td>
                      <td>{formatDollars(result.totalContributed)}</td>
                      <td>{formatDollars(result.totalContributed)}</td>
                    </tr>
                    <tr>
                      <td>Final portfolio</td>
                      <td className="fw-bold">
                        {formatDollars(result.finalDcaTotal)}
                      </td>
                      <td className="fw-bold">
                        {formatDollars(result.finalLumpSum)}
                      </td>
                    </tr>
                    <tr>
                      <td>Gain</td>
                      <td>
                        {formatDollars(
                          result.finalDcaTotal - result.totalContributed,
                        )}
                      </td>
                      <td>
                        {formatDollars(
                          result.finalLumpSum - result.totalContributed,
                        )}
                      </td>
                    </tr>
                    <tr>
                      <td>Avg buy price (index)</td>
                      <td>{result.averageBuyPrice.toFixed(2)}</td>
                      <td>{result.lumpSumBuyPrice.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <p className={shared.chartNote}>
                {result.avgCostAdvantage > 0
                  ? "DCA bought at a lower average price than the lump sum."
                  : "Lump sum bought at the same or a lower price than DCA's average. In a rising market, buying earlier is usually better."}
              </p>
            </div>
          )}

          {/* Chart 3 — Market Price Path */}
          {chartView === "pricepath" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                Market price path: {result.scenarioLabel}
                {inputs.scenario !== "flat" && (
                  <span className="text-muted fs-6 fw-normal">
                    {" "}
                    ({intensityLabel(inputs.scenarioIntensity)} intensity)
                  </span>
                )}
              </h2>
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
                    data={pricePath}
                    margin={{ top: 10, right: 20, left: 10, bottom: 24 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="month"
                      type="number"
                      domain={[0, horizonMonths]}
                      tickFormatter={formatMonth}
                      label={{
                        value: "Time",
                        position: "insideBottom",
                        offset: -12,
                      }}
                    />
                    <YAxis
                      domain={["auto", "auto"]}
                      tickFormatter={(v) => v.toFixed(0)}
                      width={55}
                    />
                    <Tooltip
                      formatter={(v: number | undefined) => [
                        (v ?? 0).toFixed(1),
                        "Price index",
                      ]}
                      labelFormatter={(m) =>
                        `Month ${m} (${formatMonth(m as number)})`
                      }
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <ReferenceLine
                      y={100}
                      stroke={CHART.ink}
                      strokeDasharray="4 3"
                      label={{
                        value: "Start (100)",
                        position: "insideTopLeft",
                        fontSize: 11,
                      }}
                    />
                    {inputs.dcaMonths > 1 && (
                      <ReferenceLine
                        x={inputs.dcaMonths - 1}
                        stroke={DCA_COLOR}
                        strokeDasharray="4 3"
                        label={{
                          value: "DCA done",
                          position: "insideTopLeft",
                          fontSize: 11,
                        }}
                      />
                    )}
                    <Line
                      type="monotone"
                      dataKey="price"
                      name="Market index"
                      stroke={CHART.orange}
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                All scenarios share the same long-run annualised return (
                {formatPercent(inputs.marketReturnRate)}), but the path shape
                determines how much the DCA strategy benefits from buying at
                different prices along the way. Use the intensity slider to make
                the path more or less extreme.
              </p>
            </div>
          )}
          <p className={styles.history}>
            <strong>What does history say?</strong> Vanguard found that lump sum
            beat a three-month DCA about{" "}
            <a
              href="https://corporate.vanguard.com/content/dam/corp/research/pdf/lump_sum_vs_cost_averaging.pdf"
              target="_blank"
              rel="noreferrer"
            >
              two-thirds of the time
            </a>
            , usually by a small margin. Spreading purchases over longer costs
            more on average, but DCA does better in the worst markets. Results
            here are before taxes.
          </p>
        </div>
      </div>

      <Footer />
    </div>
  );
}
