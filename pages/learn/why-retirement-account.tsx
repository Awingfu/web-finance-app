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
  formatStateValue,
  clamp,
  formatChartDollar,
} from "../../src/utils";
import { calcWhyRetirementAccount } from "../../src/utils/why_retirement_account_utils";
import type { WhyRetirementInputs } from "../../src/utils/why_retirement_account_utils";
import {
  BRACKETS_SINGLE,
  BRACKETS_MFJ,
  LTCG_BRACKETS_SINGLE,
  LTCG_BRACKETS_MFJ,
  STD_DEDUCTION_SINGLE,
  STD_DEDUCTION_MFJ,
} from "../../src/utils/retirement_tax_tables";
import retirementStyles from "../../styles/Retirement.module.scss";
import shared from "../../styles/shared.module.scss";

// ─── Constants ────────────────────────────────────────────────────────────────

const ROTH_COLOR = CHART.purple;
const TRAD_COLOR = CHART.orange;
const TAXABLE_COLOR = CHART.pink;
const TAX_COLOR = CHART.ink;
const EARLY_PENALTY_AGE = 60;

type ChartView = "growth" | "tax-impact";

// ─── Tax bracket range lookup ────────────────────────────────────────────
// Gross income = taxable income + standard deduction.
// Ranges shown to users so they can self-identify their bracket.

interface BracketRange {
  rate: number;
  single: string;
  mfj: string;
}

function grossRange(min: number, max: number, stdDeduction: number): string {
  const fmt = (v: number) => `$${(v + stdDeduction).toLocaleString("en-US")}`;
  return max === Infinity ? `${fmt(min)}+` : `${fmt(min)} – ${fmt(max)}`;
}

const ORDINARY_BRACKETS: BracketRange[] = BRACKETS_SINGLE.map((b, i) => {
  const mfj = BRACKETS_MFJ[i];
  return {
    rate: b.rate,
    single: grossRange(b.min, b.max, STD_DEDUCTION_SINGLE),
    mfj: grossRange(mfj.min, mfj.max, STD_DEDUCTION_MFJ),
  };
});

// LTCG thresholds are against total taxable income; gross = taxable + std deduction.
const LTCG_BRACKETS: BracketRange[] = LTCG_BRACKETS_SINGLE.map(
  ([min, max, rate], i) => {
    const [mfjMin, mfjMax] = LTCG_BRACKETS_MFJ[i];
    const range = (lo: number, hi: number, std: number) =>
      lo === 0
        ? `up to $${(hi + std).toLocaleString("en-US")}`
        : grossRange(lo, hi, std);
    return {
      rate,
      single: range(min, max, STD_DEDUCTION_SINGLE),
      mfj: range(mfjMin, mfjMax, STD_DEDUCTION_MFJ),
    };
  },
);

function bracketSubtitle(brackets: BracketRange[], rate: number): string {
  const b = brackets.find((x) => x.rate === rate);
  if (!b) return "";
  const pct = `${Math.round(b.rate * 100)}%`;
  return `Single ${pct} bracket: ${b.single}  ·  Married ${pct} bracket: ${b.mfj}`;
}

// ─── Default inputs ────────────────────────────────────────────────────────────

const DEFAULT_INPUTS: WhyRetirementInputs = {
  currentAge: 25,
  retirementAge: 65,
  annualAfterTaxContrib: 6000,
  currentMarginalRate: 0.22,
  retirementOrdinaryRate: 0.12,
  ltcgRate: 0.15,
  totalReturnRate: 0.1,
  dividendYield: 0.015,
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function WhyRetirementAccount() {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();
  const [inputs, setInputs] = useState<WhyRetirementInputs>(DEFAULT_INPUTS);
  const [chartView, setChartView] = useState<ChartView>("growth");

  const setField = <K extends keyof WhyRetirementInputs>(
    key: K,
    value: WhyRetirementInputs[K],
  ) => setInputs((prev) => ({ ...prev, [key]: value }));

  const result = useMemo(() => calcWhyRetirementAccount(inputs), [inputs]);

  const years = inputs.retirementAge - inputs.currentAge;
  const rothSavingsYears =
    result.rothVsTaxableAdvantage > 0 && inputs.annualAfterTaxContrib > 0
      ? Math.round(result.rothVsTaxableAdvantage / inputs.annualAfterTaxContrib)
      : 0;

  // Build tax-impact bar chart data
  const taxImpactData = useMemo(() => {
    const {
      finalRoth,
      finalTradAfterTax,
      finalTaxableAfterTax,
      totalOutOfPocket,
    } = result;

    const tradGross =
      result.yearlyData[result.yearlyData.length - 1]?.traditional ?? 0;
    const taxableGross =
      result.yearlyData[result.yearlyData.length - 1]?.taxable ?? 0;
    const taxableCostBasis =
      result.yearlyData[result.yearlyData.length - 1]?.taxableCostBasis ?? 0;

    const tradTaxes = tradGross - finalTradAfterTax;
    const taxableGains = Math.max(0, taxableGross - taxableCostBasis);
    const taxableTaxes = taxableGains * inputs.ltcgRate;
    // Approximate annual dividend tax drag over the period
    const taxableDividendDrag =
      taxableGross - finalTaxableAfterTax - taxableTaxes;

    return [
      {
        account: "Roth",
        contributions: totalOutOfPocket,
        taxFreeGains: Math.max(0, finalRoth - totalOutOfPocket),
        taxedGains: 0,
        taxes: 0,
      },
      {
        account: "Traditional",
        contributions: totalOutOfPocket,
        taxFreeGains: 0,
        taxedGains: Math.max(0, finalTradAfterTax - totalOutOfPocket),
        taxes: tradTaxes,
      },
      {
        account: "Taxable",
        contributions: totalOutOfPocket,
        taxFreeGains: 0,
        taxedGains: Math.max(0, finalTaxableAfterTax - totalOutOfPocket),
        taxes: taxableTaxes + Math.max(0, taxableDividendDrag),
      },
    ];
  }, [result, inputs.ltcgRate]);

  // After-tax values at every age so all three lines are directly comparable.
  // Traditional: apply withdrawal tax rate (+ 10% penalty pre-60) to the gross balance.
  // Roth: 10% penalty on earnings only before age 59.5; contributions always penalty-free.
  // Taxable: subtract LTCG owed on unrealized gains (as if sold that year); no early penalty.
  const afterTaxData = useMemo(
    () =>
      result.yearlyData.map((d, i) => {
        const earlyPenalty = d.age < EARLY_PENALTY_AGE;
        const rothContributions = inputs.annualAfterTaxContrib * i;
        const rothEarnings = Math.max(0, d.roth - rothContributions);
        return {
          age: d.age,
          roth: d.roth - (earlyPenalty ? 0.1 * rothEarnings : 0),
          traditional:
            d.traditional *
            (1 - inputs.retirementOrdinaryRate - (earlyPenalty ? 0.1 : 0)),
          taxable:
            d.taxable -
            Math.max(0, d.taxable - d.taxableCostBasis) * inputs.ltcgRate,
        };
      }),
    [
      result.yearlyData,
      inputs.retirementOrdinaryRate,
      inputs.ltcgRate,
      inputs.annualAfterTaxContrib,
    ],
  );

  return (
    <div className={retirementStyles.container}>
      <Header titleName="Why Retirement Account?" />

      <main className={retirementStyles.main}>
        <h1>Why use a retirement account?</h1>
        <p>
          See how a 401k or IRA grows compared with a taxable account, and how
          much of it you keep after tax.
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

          {/* ── Contributions ── */}
          <h2 className={shared.sectionLabel}>Contributions</h2>

          <Form.Label>Annual after-tax contribution</Form.Label>
          <TooltipOnHover
            text="The out-of-pocket cash you invest per year. All three accounts use this same amount from your pocket. The Traditional account's actual contribution is grossed up to account for the tax deduction."
            nest={
              <InputGroup className="mb-1 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.annualAfterTaxContrib)}
                  onChange={(e) =>
                    setField(
                      "annualAfterTaxContrib",
                      clamp(parseFloat(e.target.value), 0, 1_000_000),
                    )
                  }
                />
                <InputGroup.Text>/ yr</InputGroup.Text>
              </InputGroup>
            }
          />
          <p className={shared.rateHint}>
            Traditional pre-tax contribution:{" "}
            <strong>{formatDollars(result.tradPreTaxContrib)}</strong> (
            {formatDollars(inputs.annualAfterTaxContrib)} /{" "}
            {formatPercent(1 - inputs.currentMarginalRate)})
          </p>

          {/* ── Tax Rates ── */}
          <h2 className={shared.sectionLabel}>Tax rates</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Current marginal rate</Form.Label>
              <TooltipOnHover
                text="Your current federal marginal income tax rate. Used to gross up the Traditional contribution — contributing pre-tax means your actual deposit is larger for the same take-home cost."
                nest={
                  <Form.Select
                    className="mb-1"
                    value={inputs.currentMarginalRate}
                    onChange={(e) =>
                      setField(
                        "currentMarginalRate",
                        parseFloat(e.target.value),
                      )
                    }
                  >
                    {ORDINARY_BRACKETS.map((b) => (
                      <option key={b.rate} value={b.rate}>
                        {Math.round(b.rate * 100)}%
                      </option>
                    ))}
                  </Form.Select>
                }
              />
              <p className={shared.rateHint}>
                {bracketSubtitle(ORDINARY_BRACKETS, inputs.currentMarginalRate)}
              </p>
            </div>
            <div className={shared.col}>
              <Form.Label>Expected retirement tax rate</Form.Label>
              <TooltipOnHover
                text="The ordinary income tax rate you expect to pay on Traditional withdrawals in retirement. If this equals your current rate, Roth and Traditional end up equal after tax."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        Math.round(inputs.retirementOrdinaryRate * 10000) / 100,
                      )}
                      onChange={(e) =>
                        setField(
                          "retirementOrdinaryRate",
                          clamp(parseFloat(e.target.value), 0, 99) / 100,
                        )
                      }
                    />
                    <InputGroup.Text>%</InputGroup.Text>
                  </InputGroup>
                }
              />
            </div>
          </div>

          <Form.Label>Long-term capital gains rate</Form.Label>
          <TooltipOnHover
            text="Applied to qualified dividends taxed annually in the brokerage, and to gains at sale. Based on total taxable income including LTCG."
            nest={
              <Form.Select
                className="mb-1"
                value={inputs.ltcgRate}
                onChange={(e) =>
                  setField("ltcgRate", parseFloat(e.target.value))
                }
              >
                {LTCG_BRACKETS.map((b) => (
                  <option key={b.rate} value={b.rate}>
                    {Math.round(b.rate * 100)}%
                  </option>
                ))}
              </Form.Select>
            }
          />
          <p className={shared.rateHint}>
            {bracketSubtitle(LTCG_BRACKETS, inputs.ltcgRate)}
          </p>

          {/* ── Return Assumptions ── */}
          <h2 className={shared.sectionLabel}>Return assumptions</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Total annual return</Form.Label>
              <TooltipOnHover
                text="Expected average annual return for a diversified portfolio. The S&P 500 has returned ~10% annually over the long run."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        Math.round(inputs.totalReturnRate * 10000) / 100,
                      )}
                      onChange={(e) =>
                        setField(
                          "totalReturnRate",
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
              <Form.Label>Dividend yield</Form.Label>
              <TooltipOnHover
                text="Portion of total return paid as dividends, taxed annually in the brokerage account. Lower yield = less annual tax drag. Broad market index funds yield ~1.5%."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        Math.round(inputs.dividendYield * 10000) / 100,
                      )}
                      onChange={(e) =>
                        setField(
                          "dividendYield",
                          clamp(parseFloat(e.target.value), 0, 99) / 100,
                        )
                      }
                    />
                    <InputGroup.Text>%</InputGroup.Text>
                  </InputGroup>
                }
              />
            </div>
          </div>
        </Form>

        {/* ── RESULTS ──────────────────────────────────────────────────────── */}
        <div role="region" aria-label="Results" className={shared.results}>
          {/* Key insight alert */}
          <ResultHeadline
            label="A Roth leaves you with"
            value={formatDollars(Math.abs(result.rothVsTaxableAdvantage))}
          >
            {result.rothVsTaxableAdvantage >= 0 ? "more" : "less"} than a
            taxable brokerage account, after tax.
            {rothSavingsYears > 0 &&
              ` That's like ${rothSavingsYears} extra ${rothSavingsYears === 1 ? "year" : "years"} of contributions.`}
          </ResultHeadline>

          {/* Summary cards */}
          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                <span
                  className={shared.swatch}
                  style={{ background: ROTH_COLOR }}
                />
                <span>Roth after-tax at {inputs.retirementAge}</span>
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalRoth)}
              </div>
              <div className={shared.cardSub}>
                Tax-free · {years} yrs of{" "}
                {formatDollars(inputs.annualAfterTaxContrib)}/yr
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                <span
                  className={shared.swatch}
                  style={{ background: TRAD_COLOR }}
                />
                <span>Traditional after-tax at {inputs.retirementAge}</span>
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalTradAfterTax)}
              </div>
              <div className={shared.cardSub}>
                After {formatPercent(inputs.retirementOrdinaryRate)} withdrawal
                tax
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                <span
                  className={shared.swatch}
                  style={{ background: TAXABLE_COLOR }}
                />
                <span>
                  Taxable brokerage after-tax at {inputs.retirementAge}
                </span>
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalTaxableAfterTax)}
              </div>
              <div className={shared.cardSub}>
                After dividend drag + {formatPercent(inputs.ltcgRate)} LTCG
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                Roth tax savings vs brokerage
              </div>
              <div className={shared.cardValue}>
                {formatDollars(result.rothVsTaxableAdvantage)}
              </div>
              <div className={shared.cardSub}>
                Traditional saves {formatDollars(result.tradVsTaxableAdvantage)}
              </div>
            </div>
          </div>

          {/* Comparison note */}
          <p className={shared.chartNote}>
            When your current and retirement tax rates are equal, Roth and
            Traditional after-tax values are identical — the tax break just
            comes at a different time. Roth wins if your rate rises; Traditional
            wins if it falls.
          </p>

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
                id="view-tax"
                value="tax-impact"
                variant="outline-primary"
              >
                Tax impact at retirement
              </ToggleButton>
            </ToggleButtonGroup>
          </div>

          {/* Chart 1 — Growth Over Time */}
          {chartView === "growth" && (
            <>
              <div className={shared.chartWrap}>
                <h2 className={shared.chartTitle}>
                  Gross account balance over time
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
                        dataKey="roth"
                        name="Roth"
                        stroke={ROTH_COLOR}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="traditional"
                        name="Traditional"
                        stroke={TRAD_COLOR}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="taxable"
                        name="Taxable brokerage"
                        stroke={TAXABLE_COLOR}
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  )}
                </LazyChart>
                <p className={shared.chartNote}>
                  Gross balances as shown on your account statement — before
                  taxes are applied. Roth&apos;s balance is already your
                  after-tax value (nothing owed). Traditional and Taxable have
                  taxes still outstanding at withdrawal.
                </p>
              </div>
              <div className={shared.chartWrap}>
                <h2 className={shared.chartTitle}>After-tax value over time</h2>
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
                      data={afterTaxData}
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
                        dataKey="roth"
                        name="Roth"
                        stroke={ROTH_COLOR}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="traditional"
                        name="Traditional"
                        stroke={TRAD_COLOR}
                        strokeWidth={2}
                        dot={false}
                      />
                      <Line
                        type="monotone"
                        dataKey="taxable"
                        name="Taxable brokerage"
                        stroke={TAXABLE_COLOR}
                        strokeWidth={2}
                        dot={false}
                      />
                      <ReferenceLine
                        x={EARLY_PENALTY_AGE}
                        stroke={CHART.ink}
                        strokeDasharray="4 4"
                        label={{
                          value: "Age 60 — penalty lifts",
                          position: "insideTopRight",
                          fontSize: 11,
                        }}
                      />
                    </LineChart>
                  )}
                </LazyChart>
                <p className={shared.chartNote}>
                  All values are after-tax — what you&apos;d actually keep if
                  you cashed out at that age. Before age 59.5, a 10% early
                  withdrawal penalty applies: Traditional on the full balance,
                  Roth on earnings only (contributions are always penalty-free).
                  Traditional assumes{" "}
                  {Math.round(inputs.retirementOrdinaryRate * 100)}% tax on
                  withdrawal; Taxable assumes{" "}
                  {Math.round(inputs.ltcgRate * 100)}% LTCG on unrealized gains;
                  no early penalty for Taxable.
                </p>
              </div>
            </>
          )}

          {/* Chart 2 — Tax Impact at Retirement */}
          {chartView === "tax-impact" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>What you keep at retirement</h2>
              <LazyChart height={380}>
                {({
                  Bar,
                  BarChart,
                  CartesianGrid,
                  Legend,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <BarChart
                    data={taxImpactData}
                    margin={{ top: 10, right: 20, left: 10, bottom: 24 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="account" interval={0} />
                    <YAxis tickFormatter={formatChartDollar} width={65} />
                    <Tooltip
                      formatter={(
                        value: number | undefined,
                        name: string | undefined,
                      ) => [formatDollars(value ?? 0), name ?? ""]}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      itemSorter={null}
                      wrapperStyle={{ paddingBottom: 12 }}
                    />
                    <Bar
                      dataKey="contributions"
                      name="Contributions"
                      stackId="a"
                      fill={CHART.gray}
                    />
                    <Bar
                      dataKey="taxFreeGains"
                      name="Tax-free gains"
                      stackId="a"
                      fill={ROTH_COLOR}
                    />
                    <Bar
                      dataKey="taxedGains"
                      name="After-tax gains"
                      stackId="a"
                      fill={TRAD_COLOR}
                    />
                    <Bar
                      dataKey="taxes"
                      name="Taxes paid"
                      stackId="a"
                      fill={TAX_COLOR}
                    />
                  </BarChart>
                )}
              </LazyChart>
              <p className={shared.chartNote}>
                The &ldquo;Taxes paid&rdquo; segment shows how much goes to
                taxes instead of your pocket. Roth pays no taxes at all on
                growth.
              </p>
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}
