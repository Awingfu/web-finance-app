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
  calcLtcgTax,
  computeTaxableLtcg,
  getMarginalRateFromTable,
  LTCG_BRACKETS_SINGLE,
  LTCG_BRACKETS_MFJ,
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
const COMBINED_COLOR = CHART.orange;

const ORDINARY_COLOR = CHART.green;
const GAINS_COLOR = CHART.blue;
const TAX_COLOR = CHART.orange;

// ─── Formatters ────────────────────────────────────────────────────────────────

const formatRateTick = (v: number) => `${v.toFixed(0)}%`;

// ─── Types ─────────────────────────────────────────────────────────────────────

type ChartView = "breakdown" | "rates";

interface IncomeSegment {
  name: string;
  income: number;
  tax: number;
  rate: number;
  color: string;
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

function buildIncomeSegments(
  ordinaryIncome: number,
  gains: number,
  filing: FilingStatus,
  table: RetirementTaxTable,
): IncomeSegment[] {
  const segments: IncomeSegment[] = [];
  const stdDed = table.standardDeduction;
  const totalIncome = ordinaryIncome + gains;

  // Standard deduction covers ordinary income first, then gains
  const dedAmount = Math.min(totalIncome, stdDed);
  if (dedAmount > 0) {
    segments.push({
      name: "Tax-free",
      income: Math.round(dedAmount),
      tax: 0,
      rate: 0,
      color: DEDUCTION_COLOR,
    });
  }

  // Ordinary income brackets
  const taxableOrdinary = Math.max(0, ordinaryIncome - stdDed);
  for (const { min, max, rate } of table.brackets) {
    if (taxableOrdinary <= min) break;
    const incomeInBracket =
      Math.min(taxableOrdinary, max === Infinity ? taxableOrdinary : max) - min;
    if (incomeInBracket > 0) {
      segments.push({
        name: `${(rate * 100).toFixed(0)}% ordinary`,
        income: Math.round(incomeInBracket),
        tax: Math.round(incomeInBracket * rate),
        rate,
        color: ORDINARY_COLOR,
      });
    }
  }

  // LTCG / qualified dividend segments (taxable portion stacks on ordinary)
  const taxableLtcg = computeTaxableLtcg(ordinaryIncome, gains, stdDed);
  if (taxableLtcg > 0) {
    const ltcgBrackets =
      filing === "mfj" ? LTCG_BRACKETS_MFJ : LTCG_BRACKETS_SINGLE;
    let remaining = taxableLtcg;
    for (const [min, max, rate] of ltcgBrackets) {
      if (taxableOrdinary >= max) continue;
      const room = max - Math.max(min, taxableOrdinary);
      const inBracket = Math.min(remaining, room);
      if (inBracket > 0) {
        const rateLabel = rate === 0 ? "0%" : rate === 0.15 ? "15%" : "20%";
        segments.push({
          name: `LTCG ${rateLabel}`,
          income: Math.round(inBracket),
          tax: Math.round(inBracket * rate),
          rate,
          color: GAINS_COLOR,
        });
        remaining -= inBracket;
      }
      if (remaining <= 0) break;
    }
  }

  return segments;
}

function buildRateCurve(
  gains: number,
  filing: FilingStatus,
  table: RetirementTaxTable,
  maxIncome: number,
): {
  income: number;
  ordinaryEffective: number;
  ordinaryMarginal: number;
  ltcgRate: number;
  combinedEffective: number;
}[] {
  const stdDed = table.standardDeduction;
  const ltcgBrackets =
    filing === "mfj" ? LTCG_BRACKETS_MFJ : LTCG_BRACKETS_SINGLE;

  // Collect key boundary points: ordinary bracket transitions + LTCG stack boundaries
  const keyPoints = new Set<number>([0, stdDed]);
  for (const { max } of table.brackets) {
    if (max !== Infinity) {
      const g = stdDed + max;
      if (g < maxIncome) {
        keyPoints.add(g - 1);
        keyPoints.add(g);
        keyPoints.add(g + 1);
      }
    }
  }
  // Points where LTCG rate jumps (when taxableOrdinary crosses an LTCG threshold)
  for (const [min] of ltcgBrackets) {
    if (min > 0) {
      const g = stdDed + min;
      if (g < maxIncome) {
        keyPoints.add(g - 1);
        keyPoints.add(g);
        keyPoints.add(g + 1);
      }
    }
  }
  keyPoints.add(maxIncome);

  const sortedKeys = Array.from(keyPoints).sort((a, b) => a - b);
  const allPoints: number[] = [];
  for (let i = 0; i < sortedKeys.length - 1; i++) {
    const start = sortedKeys[i];
    const end = sortedKeys[i + 1];
    allPoints.push(start);
    const steps = 7;
    for (let s = 1; s < steps; s++) {
      allPoints.push(Math.round(start + ((end - start) * s) / steps));
    }
  }
  allPoints.push(sortedKeys[sortedKeys.length - 1]);

  return Array.from(new Set(allPoints))
    .sort((a, b) => a - b)
    .map((income) => {
      const taxableOrdinary = Math.max(0, income - stdDed);
      const taxableLtcg = computeTaxableLtcg(income, gains, stdDed);
      const ordTax = calcTaxFromTable(income, table);
      const lgTax = calcLtcgTax(taxableLtcg, taxableOrdinary, filing);

      const ordinaryEffective = income > 0 ? (ordTax / income) * 100 : 0;
      const ordinaryMarginal =
        income <= stdDed ? 0 : getMarginalRateFromTable(income, table) * 100;

      // Effective LTCG rate on total gains (including any portion sheltered by deduction)
      const ltcgRate = gains > 0 ? (lgTax / gains) * 100 : 0;

      const totalIncome = income + gains;
      const combinedEffective =
        totalIncome > 0 ? ((ordTax + lgTax) / totalIncome) * 100 : 0;

      return {
        income,
        ordinaryEffective,
        ordinaryMarginal,
        ltcgRate,
        combinedEffective,
      };
    });
}

// ─── Component ─────────────────────────────────────────────────────────────────

const DEFAULT_ORDINARY = 75000;
const DEFAULT_GAINS = 20000;

export default function CapitalGains() {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();

  const [filing, setFiling] = useState<FilingStatus>("single");
  const [ordinaryIncome, setOrdinaryIncome] = useState(DEFAULT_ORDINARY);
  const [gains, setGains] = useState(DEFAULT_GAINS);
  const [chartView, setChartView] = useState<ChartView>("breakdown");

  const table = useMemo(() => getPresetTable("federal", filing), [filing]);
  const stdDed = table.standardDeduction;

  const taxableOrdinary = Math.max(0, ordinaryIncome - stdDed);
  const taxableLtcg = computeTaxableLtcg(ordinaryIncome, gains, stdDed);

  const ordinaryTax = useMemo(
    () => calcTaxFromTable(ordinaryIncome, table),
    [ordinaryIncome, table],
  );
  const ltcgTax = useMemo(
    () => calcLtcgTax(taxableLtcg, taxableOrdinary, filing),
    [taxableLtcg, taxableOrdinary, filing],
  );

  const totalTax = ordinaryTax + ltcgTax;
  const totalIncome = ordinaryIncome + gains;
  const effectiveRate = totalIncome > 0 ? totalTax / totalIncome : 0;
  // Effective LTCG rate on total gains (including sheltered portion)
  const ltcgEffectiveRate = gains > 0 ? ltcgTax / gains : 0;
  const ordinaryMarginalRate =
    ordinaryIncome > stdDed
      ? getMarginalRateFromTable(ordinaryIncome, table)
      : 0;

  const segments = useMemo(
    () => buildIncomeSegments(ordinaryIncome, gains, filing, table),
    [ordinaryIncome, gains, filing, table],
  );

  const maxCurveIncome = useMemo(() => {
    const raw = Math.max(500_000, ordinaryIncome * 1.5);
    return Math.ceil(raw / 100_000) * 100_000;
  }, [ordinaryIncome]);

  const rateCurveData = useMemo(
    () => buildRateCurve(gains, filing, table, maxCurveIncome),
    [gains, filing, table, maxCurveIncome],
  );

  const ltcgThreshold =
    filing === "mfj" ? LTCG_BRACKETS_MFJ[0][1] : LTCG_BRACKETS_SINGLE[0][1];
  const ltcg20Threshold =
    filing === "mfj" ? LTCG_BRACKETS_MFJ[1][1] : LTCG_BRACKETS_SINGLE[1][1];

  return (
    <div className={retirementStyles.container}>
      <Header titleName="Capital Gains & Qualified Dividends Tax" />

      <main className={retirementStyles.main}>
        <h1>Long-term capital gains and qualified dividends</h1>
        <p>
          These are taxed at 0%, 15% or 20%, usually less than your salary. The
          rate depends on how much other income you have.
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

          <Form.Label>Ordinary income (wages, salary, etc.)</Form.Label>
          <TooltipOnHover
            text={`Wages, salary, 1099 income, short-term capital gains, and other ordinary income before any deductions. Uses ${TAX_YEAR} U.S. federal brackets.`}
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(ordinaryIncome)}
                  onChange={(e) =>
                    setOrdinaryIncome(
                      clamp(parseFloat(e.target.value), 0, 10_000_000),
                    )
                  }
                />
                <InputGroup.Text>/ yr</InputGroup.Text>
              </InputGroup>
            }
          />

          <Form.Label>Long-term capital gains / qualified dividends</Form.Label>
          <TooltipOnHover
            text="Gains from assets held longer than 1 year, plus qualified dividends from stocks and ETFs. These are taxed at special LTCG rates (0%, 15%, or 20%) instead of ordinary income rates."
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(gains)}
                  onChange={(e) =>
                    setGains(clamp(parseFloat(e.target.value), 0, 10_000_000))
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
              <span className={styles.snapshotLabel}>
                Taxable ordinary income
              </span>
              <span className={styles.snapshotValue}>
                {formatDollars(taxableOrdinary)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Taxable gains</span>
              <span className={styles.snapshotValue}>
                {formatDollars(taxableLtcg)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Ordinary income tax</span>
              <span className={styles.snapshotValue}>
                {formatDollars(ordinaryTax)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>
                LTCG / qualified div. tax
              </span>
              <span className={styles.snapshotValue}>
                {formatDollars(ltcgTax)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Total federal tax</span>
              <span className={styles.snapshotValue}>
                {formatDollars(totalTax)}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>
                Combined effective rate
              </span>
              <span className={styles.snapshotValue}>
                {totalIncome > 0 ? formatPercent(effectiveRate) : "0%"}
              </span>
            </div>
            <div className={styles.snapshotRow}>
              <span className={styles.snapshotLabel}>Your LTCG rate</span>
              <span className={styles.snapshotValue}>
                {gains > 0 ? formatPercent(ltcgEffectiveRate) : "—"}
              </span>
            </div>
          </div>
        </Form>

        {/* ── RESULTS ───────────────────────────────────────────────────────── */}
        <div role="region" aria-label="Results" className={shared.results}>
          {gains === 0 ? (
            <ResultHeadline
              label="Your federal tax is"
              value={formatDollars(totalTax)}
            >
              Enter some long-term gains or qualified dividends to see how
              they&apos;re taxed on top of your other income.
            </ResultHeadline>
          ) : (
            <ResultHeadline
              label={`Your ${formatDollars(gains)} in gains is taxed at`}
              value={formatPercent(ltcgEffectiveRate)}
            >
              {ltcgTax === 0
                ? "Your income is low enough for the 0% rate."
                : `That's ${formatDollars(ltcgTax)}. As ordinary income, it would be taxed at ${formatPercent(ordinaryMarginalRate)} or more.`}
            </ResultHeadline>
          )}

          {/* Summary cards */}
          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Total federal tax</div>
              <div className={shared.cardValue}>{formatDollars(totalTax)}</div>
              <div className={shared.cardSub}>
                {formatDollars(Math.max(0, totalIncome - totalTax))} take-home
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Combined effective rate</div>
              <div className={shared.cardValue}>
                {totalIncome > 0 ? formatPercent(effectiveRate) : "0%"}
              </div>
              <div className={shared.cardSub}>Average rate on all income</div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Your LTCG rate</div>
              <div className={shared.cardValue}>
                {gains > 0 ? formatPercent(ltcgEffectiveRate) : "—"}
              </div>
              <div className={shared.cardSub}>
                {gains > 0
                  ? `${formatDollars(ltcgTax)} in LTCG tax`
                  : "No gains entered"}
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
                id="view-breakdown"
                value="breakdown"
                variant="outline-primary"
              >
                Income breakdown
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

          {/* Chart 1 — Income Breakdown */}
          {chartView === "breakdown" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                Your combined income and tax by bracket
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
                    style={{ background: ORDINARY_COLOR }}
                  />
                  Ordinary income
                </span>
                <span>
                  <span
                    className={shared.swatch}
                    style={{ background: GAINS_COLOR }}
                  />
                  Gains and dividends
                </span>
                <span>
                  <span
                    className={shared.swatch}
                    style={{ background: TAX_COLOR }}
                  />
                  Tax owed
                </span>
              </div>

              <LazyChart height={400}>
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
                    data={segments}
                    margin={{ top: 4, right: 20, left: 10, bottom: 10 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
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
                          fill={segments[props.index]?.color}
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
                Your ordinary income fills its brackets first, and your gains
                stack on top.
              </p>
            </div>
          )}

          {/* Chart 2 — Rate Curves */}
          {chartView === "rates" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>
                How ordinary income affects your LTCG rate
              </h2>
              <p className="text-muted">
                With {formatDollars(gains)} in long-term gains held fixed, see
                how earning more ordinary income pushes gains into higher LTCG
                brackets.
              </p>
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
                        value: "Ordinary income",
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
                        `Ordinary Income: ${formatDollars(income as number)}`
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
                      dataKey="ordinaryEffective"
                      name="Ordinary effective rate"
                      stroke={EFFECTIVE_COLOR}
                      fill={EFFECTIVE_COLOR}
                      fillOpacity={0.1}
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="stepAfter"
                      dataKey="ltcgRate"
                      name="LTCG rate on gains"
                      stroke={GAINS_COLOR}
                      strokeWidth={2.5}
                      dot={false}
                    />
                    <Area
                      type="monotone"
                      dataKey="combinedEffective"
                      name="Combined effective rate"
                      stroke={COMBINED_COLOR}
                      fill={COMBINED_COLOR}
                      fillOpacity={0.08}
                      strokeWidth={2}
                      strokeDasharray="6 3"
                      dot={false}
                    />
                    {ordinaryIncome > 0 && (
                      <ReferenceLine
                        x={ordinaryIncome}
                        stroke={CHART.ink}
                        strokeDasharray="4 3"
                        label={{
                          value: "Your income",
                          position:
                            ordinaryIncome < maxCurveIncome / 2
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
                The blue line shows your LTCG rate on gains — it jumps from 0% →
                15% → 20% as ordinary income rises past the LTCG thresholds.
                Your ordinary income uses up the low-rate space first.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* ── EDUCATIONAL SECTION ───────────────────────────────────────────────── */}
      <div className={shared.learnSection}>
        <h2>Understanding capital gains and qualified dividends</h2>
        <div className={shared.learnGrid}>
          <div className={shared.learnCard}>
            <h3>Long-term vs short-term</h3>
            <p>
              <strong>Long-term capital gains</strong> (assets held &gt; 1 year)
              and <strong>qualified dividends</strong> are taxed at preferential
              rates: 0%, 15%, or 20%.
            </p>
            <p>
              <strong>Short-term gains</strong> (assets held ≤ 1 year) are taxed
              as ordinary income — the same as your salary. Holding investments
              longer than a year can dramatically lower your tax bill.
            </p>
          </div>
          <div className={shared.learnCard}>
            <h3>The 0% bracket</h3>
            <p>
              If your total taxable income (ordinary + gains) stays below{" "}
              <strong>
                {formatDollars(ltcgThreshold)} (
                {filing === "mfj" ? "MFJ" : "single"}, {TAX_YEAR})
              </strong>
              , your long-term gains and qualified dividends are taxed at{" "}
              <strong>0%</strong>.
            </p>
            <p>
              Early retirees, gap-year takers, and low-income years can harvest
              gains tax-free by staying in this bracket — a powerful strategy.
            </p>
          </div>
          <div className={shared.learnCard}>
            <h3>The stacking effect</h3>
            <p>
              Ordinary income fills the LTCG brackets first. Once taxable
              ordinary income exceeds{" "}
              <strong>{formatDollars(ltcgThreshold)}</strong>, every dollar of
              gains is taxed at 15%. Above{" "}
              <strong>{formatDollars(ltcg20Threshold)}</strong>, it&apos;s 20%.
            </p>
            <p>
              This means the same {formatDollars(gains)} gain can cost{" "}
              {formatDollars(0)}, {formatDollars(gains * 0.15)}, or{" "}
              {formatDollars(gains * 0.2)} in federal taxes depending entirely
              on your ordinary income level.
            </p>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
