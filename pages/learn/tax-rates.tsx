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
  calcTaxFromTable,
  getPresetTable,
  getMarginalRateFromTable,
} from "../../src/utils/retirement_tax_tables";
import type {
  FilingStatus,
  RetirementTaxTable,
} from "../../src/utils/retirement_tax_tables";
import retirementStyles from "../../styles/Retirement.module.scss";
import shared from "../../styles/shared.module.scss";
import styles from "../../styles/TaxRates.module.scss";
import { TAX_YEAR } from "../../src/utils/constants";

// ─── Colors ────────────────────────────────────────────────────────────────────

const DEDUCTION_COLOR = CHART.gray;
const EFFECTIVE_COLOR = CHART.green;
const MARGINAL_COLOR = CHART.orange;

const INCOME_COLOR = CHART.green;
const TAX_COLOR = CHART.orange;

// ─── Formatters ────────────────────────────────────────────────────────────────

const formatRateTick = (v: number) => `${v.toFixed(0)}%`;

// ─── Types ─────────────────────────────────────────────────────────────────────

type ChartView = "breakdown" | "rates";

interface BracketSegment {
  name: string;
  income: number;
  tax: number;
  rate: number;
  color: string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function buildBracketSegments(
  grossIncome: number,
  table: RetirementTaxTable,
): BracketSegment[] {
  const segments: BracketSegment[] = [];
  const stdDed = table.standardDeduction;
  const dedAmount = Math.min(grossIncome, stdDed);

  if (dedAmount > 0) {
    segments.push({
      name: "Tax-free",
      income: Math.round(dedAmount),
      tax: 0,
      rate: 0,
      color: DEDUCTION_COLOR,
    });
  }

  const taxable = Math.max(0, grossIncome - stdDed);

  for (const { min, max, rate } of table.brackets) {
    if (taxable <= min) break;
    const incomeInBracket =
      Math.min(taxable, max === Infinity ? taxable : max) - min;
    segments.push({
      name: `${(rate * 100).toFixed(0)}%`,
      income: Math.round(incomeInBracket),
      tax: Math.round(incomeInBracket * rate),
      rate,
      color: INCOME_COLOR,
    });
  }

  return segments;
}

function buildRateCurve(
  table: RetirementTaxTable,
  maxIncome: number,
): { income: number; effectiveRate: number; marginalRate: number }[] {
  const stdDed = table.standardDeduction;

  // Key boundary points (gross income at which bracket changes)
  const keyPoints = new Set<number>([0, stdDed]);
  for (const { max } of table.brackets) {
    if (max !== Infinity) {
      const grossBoundary = stdDed + max;
      if (grossBoundary < maxIncome) {
        keyPoints.add(grossBoundary - 1);
        keyPoints.add(grossBoundary);
        keyPoints.add(grossBoundary + 1);
      }
    }
  }
  keyPoints.add(maxIncome);

  // Add interpolation points between boundaries
  const sortedKeys = Array.from(keyPoints).sort((a, b) => a - b);
  const allPoints: number[] = [];
  for (let i = 0; i < sortedKeys.length - 1; i++) {
    const start = sortedKeys[i];
    const end = sortedKeys[i + 1];
    allPoints.push(start);
    const steps = 8;
    for (let s = 1; s < steps; s++) {
      allPoints.push(Math.round(start + ((end - start) * s) / steps));
    }
  }
  allPoints.push(sortedKeys[sortedKeys.length - 1]);

  return Array.from(new Set(allPoints))
    .sort((a, b) => a - b)
    .map((income) => {
      const tax = calcTaxFromTable(income, table);
      const effectiveRate = income > 0 ? (tax / income) * 100 : 0;
      const marginalRate =
        income <= stdDed ? 0 : getMarginalRateFromTable(income, table) * 100;
      return { income, effectiveRate, marginalRate };
    });
}

// ─── Component ─────────────────────────────────────────────────────────────────

const DEFAULT_INCOME = 85000;

export default function TaxRates() {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();

  const [filing, setFiling] = useState<FilingStatus>("single");
  const [grossIncome, setGrossIncome] = useState(DEFAULT_INCOME);
  const [chartView, setChartView] = useState<ChartView>("breakdown");

  const table = useMemo(() => getPresetTable("federal", filing), [filing]);

  const totalTax = useMemo(
    () => calcTaxFromTable(grossIncome, table),
    [grossIncome, table],
  );
  const stdDed = table.standardDeduction;
  const taxableIncome = Math.max(0, grossIncome - stdDed);
  const effectiveRate = grossIncome > 0 ? totalTax / grossIncome : 0;
  const marginalRate =
    grossIncome > stdDed ? getMarginalRateFromTable(grossIncome, table) : 0;
  const takeHome = grossIncome - totalTax;

  const breakdownData = useMemo(
    () => buildBracketSegments(grossIncome, table),
    [grossIncome, table],
  );

  const maxCurveIncome = useMemo(() => {
    const raw = Math.max(500_000, grossIncome * 1.5);
    return Math.ceil(raw / 100_000) * 100_000;
  }, [grossIncome]);

  const rateCurveData = useMemo(
    () => buildRateCurve(table, maxCurveIncome),
    [table, maxCurveIncome],
  );

  const isBelowDeduction = grossIncome <= stdDed;
  const flatTax = marginalRate > 0 ? grossIncome * marginalRate : null;
  const bracketSavings = flatTax !== null ? flatTax - totalTax : null;

  return (
    <div className={retirementStyles.container}>
      <Header titleName="How Federal Income Tax Works" />

      <main className={retirementStyles.main}>
        <h1>How federal income tax works</h1>
        <p>
          Each slice of your income is taxed at its own rate. Being in the 22%
          bracket doesn&apos;t mean paying 22% on everything, so your average
          rate is always lower than your top rate.
        </p>
      </main>

      <div className={retirementStyles.content}>
        {/* ── FORM ──────────────────────────────────────────────────────────── */}
        <Form className={retirementStyles.form}>
          <h2 className={shared.sectionLabel}>Your situation</h2>

          <Form.Label>Filing status</Form.Label>
          <Form.Select
            className="mb-3"
            value={filing}
            onChange={(e) => setFiling(e.target.value as FilingStatus)}
          >
            <option value="single">Single</option>
            <option value="mfj">Married filing jointly</option>
          </Form.Select>

          <Form.Label>Annual gross income</Form.Label>
          <TooltipOnHover
            text={`Your total gross income before any deductions or taxes. Uses ${TAX_YEAR} U.S. federal brackets.`}
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(grossIncome)}
                  onChange={(e) =>
                    setGrossIncome(
                      clamp(parseFloat(e.target.value), 0, 10_000_000),
                    )
                  }
                />
                <InputGroup.Text>/ yr</InputGroup.Text>
              </InputGroup>
            }
          />

          <h2 className={shared.sectionLabel}>{TAX_YEAR} tax snapshot</h2>

          <div className={styles.taxSnapshot}>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Standard deduction</span>
              <span className={styles.snapshotValue}>
                {formatDollars(stdDed)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Taxable income</span>
              <span className={styles.snapshotValue}>
                {formatDollars(taxableIncome)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Total federal tax</span>
              <span className={styles.snapshotValue}>
                {formatDollars(totalTax)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Effective rate</span>
              <span className={styles.snapshotValue}>
                {isBelowDeduction ? "0%" : formatPercent(effectiveRate)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Marginal rate</span>
              <span className={styles.snapshotValue}>
                {marginalRate > 0 ? formatPercent(marginalRate) : "0%"}
              </span>
            </div>
          </div>
        </Form>

        {/* ── RESULTS ───────────────────────────────────────────────────────── */}
        <div role="region" aria-label="Results" className={shared.results}>
          {isBelowDeduction ? (
            <ResultHeadline label="Your federal income tax is" value="$0">
              Your {formatDollars(grossIncome)} income is fully covered by the
              standard deduction.
            </ResultHeadline>
          ) : (
            <ResultHeadline
              label="On average, you pay"
              value={formatPercent(effectiveRate)}
            >
              Your top (marginal) rate is {formatPercent(marginalRate)}, but
              only your last dollars are taxed at it.
              {bracketSavings !== null &&
                bracketSavings > 100 &&
                ` You pay ${formatDollars(bracketSavings)} less than a flat ${formatPercent(marginalRate)} on everything.`}
            </ResultHeadline>
          )}

          {/* Summary cards */}
          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Total federal tax</div>
              <div className={shared.cardValue}>{formatDollars(totalTax)}</div>
              <div className={shared.cardSub}>
                {formatDollars(takeHome)} take-home
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Effective rate</div>
              <div className={shared.cardValue}>
                {isBelowDeduction ? "0%" : formatPercent(effectiveRate)}
              </div>
              <div className={shared.cardSub}>Average rate on all income</div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Marginal rate</div>
              <div className={shared.cardValue}>
                {marginalRate > 0 ? formatPercent(marginalRate) : "0%"}
              </div>
              <div className={shared.cardSub}>Rate on your next dollar</div>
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
                id="view-breakdown"
                value="breakdown"
                variant="outline-primary"
              >
                Bracket breakdown
              </ToggleButton>
              <ToggleButton
                id="view-rates"
                value="rates"
                variant="outline-primary"
              >
                Rate curves
              </ToggleButton>
            </ToggleButtonGroup>
          </div>

          {/* Chart 1 — Bracket Breakdown */}
          {chartView === "breakdown" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                How your income is taxed by bracket
              </h2>

              <div className={shared.chartLegend}>
                <span>
                  <span
                    className={shared.swatch}
                    style={{ background: DEDUCTION_COLOR }}
                  />
                  Tax-free income
                </span>
                <span>
                  <span
                    className={shared.swatch}
                    style={{ background: INCOME_COLOR }}
                  />
                  Taxed income
                </span>
                <span>
                  <span
                    className={shared.swatch}
                    style={{ background: TAX_COLOR }}
                  />
                  Tax owed
                </span>
              </div>

              <LazyChart height={360}>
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
                    data={breakdownData}
                    margin={{ top: 4, right: 20, left: 10, bottom: 10 }}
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
                      itemStyle={tooltipLabelStyle}
                    />
                    <Bar
                      dataKey="income"
                      name="Income in bracket"
                      radius={[4, 4, 0, 0]}
                      shape={(props: BarShapeProps) => (
                        <Rectangle
                          {...props}
                          fill={breakdownData[props.index]?.color}
                        />
                      )}
                    />
                    <Bar
                      dataKey="tax"
                      name="Tax owed"
                      fill={TAX_COLOR}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                Only income <em>within</em> your top bracket is taxed at your
                marginal rate (
                {marginalRate > 0 ? formatPercent(marginalRate) : "0%"}).
              </p>
            </div>
          )}

          {/* Chart 2 — Rate Curves */}
          {chartView === "rates" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                Effective vs marginal rate as income rises
              </h2>
              <LazyChart height={380}>
                {({
                  Area,
                  CartesianGrid,
                  ComposedChart,
                  Legend,
                  Line,
                  ReferenceLine,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <ComposedChart
                    data={rateCurveData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 28 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="income"
                      type="number"
                      domain={[0, maxCurveIncome]}
                      tickFormatter={formatChartDollar}
                      label={{
                        value: "Gross income",
                        position: "insideBottom",
                        offset: -14,
                      }}
                    />
                    <YAxis
                      tickFormatter={formatRateTick}
                      domain={[0, 40]}
                      width={45}
                    />
                    <Tooltip
                      formatter={(
                        value: number | undefined,
                        name: string | undefined,
                      ) => [`${(value ?? 0).toFixed(1)}%`, name ?? ""]}
                      labelFormatter={(income) =>
                        `Income: ${formatDollars(income as number)}`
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
                    <Area
                      type="monotone"
                      dataKey="effectiveRate"
                      name="Effective rate"
                      stroke={EFFECTIVE_COLOR}
                      fill={EFFECTIVE_COLOR}
                      fillOpacity={0.15}
                      strokeWidth={2.5}
                      dot={false}
                    />
                    <Line
                      type="stepAfter"
                      dataKey="marginalRate"
                      name="Marginal rate"
                      stroke={MARGINAL_COLOR}
                      strokeWidth={2}
                      dot={false}
                      strokeDasharray="6 3"
                    />
                    {grossIncome > 0 && (
                      <ReferenceLine
                        x={grossIncome}
                        stroke={CHART.ink}
                        strokeDasharray="4 3"
                        label={{
                          value: "Your income",
                          position:
                            grossIncome < maxCurveIncome / 2
                              ? "insideTopLeft"
                              : "insideTopRight",
                          fontSize: 11,
                        }}
                      />
                    )}
                  </ComposedChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                The <strong>effective rate</strong> (solid) rises smoothly. The{" "}
                <strong>marginal rate</strong> (dashed) jumps at each bracket
                boundary. The gap between them is the benefit of progressive
                taxation — lower dollars are always taxed at lower rates.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── EDUCATIONAL SECTION ───────────────────────────────────────────────── */}
      <div className={shared.learnSection}>
        <h2>Understanding tax rates</h2>
        <div className={shared.learnGrid}>
          <div className={shared.learnCard}>
            <h3>Marginal rate</h3>
            <p>
              Your <strong>marginal rate</strong> is the tax rate on your{" "}
              <em>next dollar</em> of income. If you&apos;re in the 22% bracket,
              earning one more dollar costs you 22¢ in federal taxes.
            </p>
            <p>
              Use it for decisions like: &ldquo;How much more will I take home
              from a raise?&rdquo; or &ldquo;How much does a Traditional 401k
              contribution save me this year?&rdquo;
            </p>
          </div>
          <div className={shared.learnCard}>
            <h3>Effective rate</h3>
            <p>
              Your <strong>effective rate</strong> is your total tax bill
              divided by your gross income. It reflects what you{" "}
              <em>actually</em> pay on average — and it&apos;s always lower than
              your marginal rate.
            </p>
            <p>
              Use it to understand your overall tax burden, compare
              year-over-year, or plan your budget around the total tax owed.
            </p>
          </div>
          <div className={shared.learnCard}>
            <h3>The bracket myth</h3>
            <p>
              A common fear: &ldquo;If I earn one more dollar and move into the
              22% bracket, all my income gets taxed at 22%.&rdquo;{" "}
              <strong>This is false.</strong>
            </p>
            <p>
              Only the dollars <em>within</em> each bracket are taxed at that
              bracket&apos;s rate. Lower brackets fill first. Moving up a
              bracket never reduces your take-home pay.
            </p>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
