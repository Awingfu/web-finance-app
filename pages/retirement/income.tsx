// TODO (Retirement Income Planner)
// 1. Better tax bracket awareness per withdrawal type — show effective rate per source
// 2. Allow users to customize withdrawal order priorities
// 3. Allow user to opt into early withdrawal penalties for pre-60 withdrawals (checkbox)

import { useState, useMemo } from "react";
import type { ReactNode } from "react";
import {
  Alert,
  Button,
  Form,
  ToggleButton,
  ToggleButtonGroup,
} from "react-bootstrap";
import {
  DataTable,
  Header,
  Footer,
  FormRow,
  FormRows,
  LazyChart,
  NumberField,
  ResultHeadline,
} from "../../src/components";
import { useChartTooltipProps } from "../../src/utils/ThemeContext";
import { formatDollars, downloadCSV, formatChartDollar } from "../../src/utils";
import { CHART } from "../../src/utils/chartColors";
import {
  simulateRetirementIncome,
  summarizeSimulation,
  RetirementIncomeInputs,
  FilingStatus,
  WithdrawalStrategy,
  INCOME_LAST_UPDATED,
  STANDARD_DEDUCTION_SINGLE,
  STANDARD_DEDUCTION_MFJ,
  EARLY_WITHDRAWAL_PENALTY_AGE,
  getRmdStartAge,
} from "../../src/utils/retirement_income_utils";
import styles from "../../styles/Retirement.module.scss";
import incomeStyles from "../../styles/RetirementIncome.module.scss";
import shared from "../../styles/shared.module.scss";

// The chart stacks these in the order listed
const SOURCES = {
  cash: { name: "Cash and savings", color: CHART.green },
  ss: { name: "Social Security", color: CHART.blue },
  pension: { name: "Pension", color: CHART.gold },
  other: { name: "Other income", color: CHART.gray },
  brokerage: { name: "Brokerage", color: CHART.pink },
  k401: { name: "401k and IRA", color: CHART.orange },
  roth: { name: "Roth", color: CHART.purple },
} as const;

type Source = keyof typeof SOURCES;

const DEFAULT_SOURCES: Source[] = ["cash", "ss", "k401"];

const tooltipFormatter = (
  value: number | undefined,
  name: string | undefined,
) => [formatDollars(value ?? 0), name ?? ""];

const ageRange = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** Rates are stored as fractions but entered as percentages */
const toPercent = (rate: number) => Math.round(rate * 10000) / 100;

interface AgeSelectProps {
  id: string;
  label: string;
  value: number;
  from: number;
  to: number;
  onChange: (age: number) => void;
  className?: string;
}

const AgeSelect = ({
  id,
  label,
  value,
  from,
  to,
  onChange,
  className,
}: AgeSelectProps) => (
  <Form.Group controlId={id} className={className}>
    <Form.Label>{label}</Form.Label>
    <Form.Select
      value={value}
      onChange={(e) => onChange(parseInt(e.target.value))}
    >
      {ageRange(from, to).map((age) => (
        <option key={age} value={age}>
          {age}
        </option>
      ))}
    </Form.Select>
  </Form.Group>
);

type ChartView = "income" | "balances";

const DEFAULT_INPUTS: RetirementIncomeInputs = {
  currentAge: 65,
  lifeExpectancyAge: 90,
  ssnMonthlyBenefit: 2000,
  ssnStartAge: 67,
  pensionMonthlyBenefit: 0,
  pensionStartAge: 65,
  otherAnnualIncome: 0,
  balance401k: 250000,
  balanceBrokerage: 0,
  brokerageCostBasisPercent: 50,
  balanceRoth: 0,
  balanceCash: 100000,
  cashInterestRate: 0.01,
  strategy: "set_withdrawal_rate",
  desiredAnnualIncome: 39000,
  annualGrowthRate: 0.07,
  filingStatus: "single",
};

function RetirementIncome() {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();

  const [inputs, setInputs] = useState<RetirementIncomeInputs>(DEFAULT_INPUTS);

  const [shownSources, setShownSources] = useState<Source[]>(DEFAULT_SOURCES);

  const [chartView, setChartView] = useState<ChartView>("income");
  const [showTable, setShowTable] = useState(false);

  const setField = <K extends keyof RetirementIncomeInputs>(
    key: K,
    value: RetirementIncomeInputs[K],
  ) => setInputs((prev) => ({ ...prev, [key]: value }));

  const addSource = (source: Source) =>
    setShownSources((prev) => [...prev, source]);

  /** Hides a source and puts its fields back to their defaults */
  const removeSource = (
    source: Source,
    cleared: Partial<RetirementIncomeInputs>,
  ) => {
    setInputs((prev) => ({ ...prev, ...cleared }));
    setShownSources((prev) => prev.filter((shown) => shown !== source));
  };

  const rows = useMemo(() => simulateRetirementIncome(inputs), [inputs]);
  const summary = useMemo(() => summarizeSimulation(rows), [rows]);

  const hasEarlyWithdrawal = inputs.currentAge < EARLY_WITHDRAWAL_PENALTY_AGE;

  const rmdStartAge = getRmdStartAge(inputs.currentAge);

  const deduction =
    inputs.filingStatus === "mfj"
      ? STANDARD_DEDUCTION_MFJ
      : STANDARD_DEDUCTION_SINGLE;

  const handleCSV = () => {
    const headers = [
      "Age",
      "SS Income ($)",
      "Pension Income ($)",
      "Other Income ($)",
      "401k Withdrawal ($)",
      "Brokerage Withdrawal ($)",
      "Roth/After-Tax Withdrawal ($)",
      "Cash Withdrawal ($)",
      "Total Gross Income ($)",
      "Federal Tax ($)",
      "Early Withdrawal Penalty ($)",
      "Net Income ($)",
      "401k Balance ($)",
      "Brokerage Balance ($)",
      "Roth/After-Tax Balance ($)",
      "Cash Balance ($)",
      "Total Balance ($)",
    ];
    const dataRows = rows.map((r) => [
      r.age,
      r.ssIncome,
      r.pensionIncome,
      r.otherIncome,
      r.withdrawal401k,
      r.withdrawalBrokerage,
      r.withdrawalRoth,
      r.withdrawalCash,
      r.totalGrossIncome,
      r.federalTax,
      r.earlyWithdrawalPenalty,
      r.netIncome,
      r.balance401k,
      r.balanceBrokerage,
      r.balanceRoth,
      r.balanceCash,
      r.totalBalance,
    ]);
    downloadCSV("retirement-income-plan.csv", [headers, ...dataRows]);
  };

  // Leave out sources that never pay anything
  const hasPensionData = rows.some((r) => r.pensionIncome > 0);
  const hasOtherData = rows.some((r) => r.otherIncome > 0);
  const has401kData = rows.some((r) => r.withdrawal401k > 0);
  const hasBrokerageData = rows.some((r) => r.withdrawalBrokerage > 0);
  const hasRothData = rows.some((r) => r.withdrawalRoth > 0);
  const hasCashData = rows.some((r) => r.withdrawalCash > 0);
  const hasPenaltyData = rows.some((r) => r.earlyWithdrawalPenalty > 0);
  const incomeBars = (
    [
      ["cash", "withdrawalCash"],
      ["ss", "ssIncome"],
      ["pension", "pensionIncome"],
      ["other", "otherIncome"],
      ["brokerage", "withdrawalBrokerage"],
      ["k401", "withdrawal401k"],
      ["roth", "withdrawalRoth"],
    ] as const
  ).filter(([, dataKey]) => rows.some((r) => r[dataKey] > 0));
  const balanceAreas = (
    [
      ["cash", "balanceCash"],
      ["brokerage", "balanceBrokerage"],
      ["k401", "balance401k"],
      ["roth", "balanceRoth"],
    ] as const
  ).filter(([, dataKey]) => rows.some((r) => r[dataKey] > 0));

  // The first year required withdrawals lift income clearly above the target
  const rmdSurplusAge =
    inputs.strategy === "set_withdrawal_rate"
      ? rows.find(
          (r) =>
            r.rmdAmount > 0 &&
            r.totalGrossIncome > inputs.desiredAnnualIncome * 1.01,
        )?.age
      : undefined;

  const endBalance = rows[rows.length - 1]?.totalBalance ?? 0;
  const { ageAccountsDepleted } = summary;
  const isSpendDown = inputs.strategy === "spend_down";
  const yearsShort =
    ageAccountsDepleted === null
      ? 0
      : inputs.lifeExpectancyAge - ageAccountsDepleted;

  const sourceRows: Record<
    Source,
    {
      value: string;
      hint: string;
      cleared: Partial<RetirementIncomeInputs>;
      fields: ReactNode;
    }
  > = {
    cash: {
      value: formatDollars(inputs.balanceCash),
      hint: "Spent first, because it usually earns the least.",
      cleared: { balanceCash: 0, cashInterestRate: 0.01 },
      fields: (
        <>
          <NumberField
            id="cash-balance"
            label="Balance"
            prefix="$"
            value={inputs.balanceCash}
            onChange={(v) => setField("balanceCash", v)}
          />
          <NumberField
            id="cash-interest"
            label="Interest rate"
            suffix="%"
            max={20}
            value={toPercent(inputs.cashInterestRate)}
            onChange={(v) => setField("cashInterestRate", v / 100)}
          />
        </>
      ),
    },
    ss: {
      value: `${formatDollars(inputs.ssnMonthlyBenefit)} a month from ${inputs.ssnStartAge}`,
      hint: "Find your estimate at ssa.gov/myaccount. Starting at 62 pays about 30% less, and waiting until 70 adds 8% for each year after 67.",
      cleared: { ssnMonthlyBenefit: 0, ssnStartAge: 67 },
      fields: (
        <>
          <NumberField
            id="ss-benefit"
            label="Per month"
            prefix="$"
            max={10000}
            value={inputs.ssnMonthlyBenefit}
            onChange={(v) => setField("ssnMonthlyBenefit", v)}
          />
          <AgeSelect
            id="ss-age"
            label="Starts at age"
            from={62}
            to={70}
            value={inputs.ssnStartAge}
            onChange={(age) => setField("ssnStartAge", age)}
          />
        </>
      ),
    },
    pension: {
      value: `${formatDollars(inputs.pensionMonthlyBenefit)} a month from ${inputs.pensionStartAge}`,
      hint: "Taxed as ordinary income.",
      cleared: { pensionMonthlyBenefit: 0, pensionStartAge: 65 },
      fields: (
        <>
          <NumberField
            id="pension-benefit"
            label="Per month"
            prefix="$"
            max={100000}
            value={inputs.pensionMonthlyBenefit}
            onChange={(v) => setField("pensionMonthlyBenefit", v)}
          />
          <AgeSelect
            id="pension-age"
            label="Starts at age"
            from={40}
            to={90}
            value={inputs.pensionStartAge}
            onChange={(age) => setField("pensionStartAge", age)}
          />
        </>
      ),
    },
    other: {
      value: `${formatDollars(inputs.otherAnnualIncome)} a year`,
      hint: "Rent, part-time work, an annuity, or anything else that pays the same each year. Taxed as ordinary income.",
      cleared: { otherAnnualIncome: 0 },
      fields: (
        <NumberField
          id="other-income"
          label="Per year"
          prefix="$"
          value={inputs.otherAnnualIncome}
          onChange={(v) => setField("otherAnnualIncome", v)}
        />
      ),
    },
    brokerage: {
      value: formatDollars(inputs.balanceBrokerage),
      hint: "Your cost basis is the share you originally put in. Only the rest, your gains, is taxed when you withdraw, at long-term capital gains rates.",
      cleared: { balanceBrokerage: 0, brokerageCostBasisPercent: 50 },
      fields: (
        <>
          <NumberField
            id="brokerage-balance"
            label="Balance"
            prefix="$"
            value={inputs.balanceBrokerage}
            onChange={(v) => setField("balanceBrokerage", v)}
          />
          <NumberField
            id="brokerage-basis"
            label="Cost basis"
            suffix="%"
            max={100}
            value={inputs.brokerageCostBasisPercent}
            onChange={(v) => setField("brokerageCostBasisPercent", v)}
          />
        </>
      ),
    },
    k401: {
      value: formatDollars(inputs.balance401k),
      hint: `Traditional accounts, taxed as ordinary income when you withdraw. Required withdrawals start at age ${rmdStartAge}.`,
      cleared: { balance401k: 0 },
      fields: (
        <NumberField
          id="401k-balance"
          label="Balance"
          prefix="$"
          value={inputs.balance401k}
          onChange={(v) => setField("balance401k", v)}
        />
      ),
    },
    roth: {
      value: formatDollars(inputs.balanceRoth),
      hint: "Roth IRA, Roth 401k and after-tax 401k. Withdrawals are tax-free, so this is spent last to keep growing.",
      cleared: { balanceRoth: 0 },
      fields: (
        <NumberField
          id="roth-balance"
          label="Balance"
          prefix="$"
          value={inputs.balanceRoth}
          onChange={(v) => setField("balanceRoth", v)}
        />
      ),
    },
  };

  const allSources = Object.keys(SOURCES) as Source[];
  const hiddenSources = allSources.filter((s) => !shownSources.includes(s));

  return (
    <div className={styles.container}>
      <Header titleName="Retirement Income Planner" />

      <main className={styles.main}>
        <h1>Retirement income planner</h1>
        <p>
          Plan withdrawals that meet your income goal, including taxes, required
          withdrawals and Social Security.
        </p>
      </main>

      <div className={styles.content}>
        <Form className={styles.form}>
          <h2 className={shared.sectionLabel}>Your plan</h2>
          <Form.Group controlId="strategy" className="mb-3">
            <Form.Label>Withdrawal strategy</Form.Label>
            <Form.Select
              value={inputs.strategy}
              onChange={(e) =>
                setField("strategy", e.target.value as WithdrawalStrategy)
              }
            >
              <option value="set_withdrawal_rate">
                Take the same income each year
              </option>
              <option value="maintain_wealth">Live off the growth</option>
              <option value="spend_down">Spend everything by a set age</option>
            </Form.Select>
          </Form.Group>
          <div className={shared.twoCol}>
            {inputs.strategy === "set_withdrawal_rate" && (
              <NumberField
                id="desired-income"
                className={shared.col}
                label="Yearly income"
                prefix="$"
                value={inputs.desiredAnnualIncome}
                onChange={(v) => setField("desiredAnnualIncome", v)}
              />
            )}
            <NumberField
              id="growth"
              className={shared.col}
              label="Yearly growth"
              suffix="%"
              max={30}
              value={toPercent(inputs.annualGrowthRate)}
              onChange={(v) => setField("annualGrowthRate", v / 100)}
            />
          </div>
          <p className={shared.rateHint}>
            Amounts are in today&apos;s dollars, so use growth after inflation.
            The S&amp;P 500 has averaged about 7% a year.
          </p>

          <h2 className={shared.sectionLabel}>About you</h2>
          <div className={shared.twoCol}>
            <AgeSelect
              id="current-age"
              className={shared.col}
              label="Age now"
              from={20}
              to={100}
              value={inputs.currentAge}
              onChange={(age) => {
                setField("currentAge", age);
                if (inputs.lifeExpectancyAge <= age) {
                  setField("lifeExpectancyAge", age + 1);
                }
              }}
            />
            <AgeSelect
              id="end-age"
              className={shared.col}
              label={isSpendDown ? "Spend it all by age" : "Plan until age"}
              from={inputs.currentAge + 1}
              to={119}
              value={inputs.lifeExpectancyAge}
              onChange={(age) => setField("lifeExpectancyAge", age)}
            />
          </div>
          <Form.Group controlId="filing-status" className="mb-3">
            <Form.Label>Filing status</Form.Label>
            <Form.Select
              value={inputs.filingStatus}
              onChange={(e) =>
                setField("filingStatus", e.target.value as FilingStatus)
              }
            >
              <option value="single">Single</option>
              <option value="mfj">Married filing jointly</option>
            </Form.Select>
          </Form.Group>
          <p className={shared.rateHint}>
            Uses {INCOME_LAST_UPDATED} federal tax brackets and the{" "}
            {formatDollars(deduction)} standard deduction, plus the extra
            deductions from age 65
            {inputs.filingStatus === "mfj" &&
              " (assuming you are both the same age)"}
            . State tax isn&apos;t included.
          </p>

          <h2 className={shared.sectionLabel}>Income and accounts</h2>
          <FormRows>
            {allSources
              .filter((source) => shownSources.includes(source))
              .map((source) => {
                const { value, hint, cleared, fields } = sourceRows[source];
                const { name, color } = SOURCES[source];
                return (
                  <FormRow
                    key={source}
                    title={name}
                    value={value}
                    color={color}
                    hint={hint}
                    defaultOpen={
                      source === "cash" || !DEFAULT_SOURCES.includes(source)
                    }
                  >
                    {fields}
                    <button
                      type="button"
                      className={incomeStyles.remove}
                      aria-label={`Remove ${name}`}
                      onClick={() => removeSource(source, cleared)}
                    >
                      Remove
                    </button>
                  </FormRow>
                );
              })}
          </FormRows>
          {hiddenSources.length > 0 && (
            <div className={incomeStyles.addSources}>
              {hiddenSources.map((source) => (
                <Button
                  key={source}
                  variant="outline-primary"
                  onClick={() => addSource(source)}
                >
                  + {SOURCES[source].name}
                </Button>
              ))}
            </div>
          )}
        </Form>

        <section aria-label="Results" className={shared.results}>
          {isSpendDown ? (
            <ResultHeadline
              label="You can spend each year"
              value={formatDollars(rows[0]?.totalGrossIncome ?? 0)}
            >
              before tax, using up every account by age{" "}
              {inputs.lifeExpectancyAge}.
            </ResultHeadline>
          ) : ageAccountsDepleted !== null ? (
            <ResultHeadline
              label="Your money runs out at age"
              value={ageAccountsDepleted}
            >
              {yearsShort > 0
                ? `That's ${yearsShort} ${yearsShort === 1 ? "year" : "years"} before the end of your plan. Try a lower yearly income, more savings, or spending everything by a set age.`
                : "That's right at the end of your plan."}
            </ResultHeadline>
          ) : (
            <ResultHeadline
              label={`Your money lasts through age ${inputs.lifeExpectancyAge}, with`}
              value={formatDollars(endBalance)}
            >
              left over.
              {inputs.strategy === "maintain_wealth" &&
                " Each year you spend only what your investments earn, plus Social Security, so what you started with stays invested. Cash is spent first and isn't replaced."}
            </ResultHeadline>
          )}

          {hasEarlyWithdrawal && (
            <Alert variant="warning">
              <strong>Early withdrawals cost extra.</strong> Taking money from a
              401k or Roth before age {EARLY_WITHDRAWAL_PENALTY_AGE} adds a 10%
              penalty on top of income tax.
            </Alert>
          )}

          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Income before tax</div>
              <div className={shared.cardValue}>
                {formatDollars(summary.totalGrossIncome)}
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Federal tax</div>
              <div className={shared.cardValue}>
                {formatDollars(summary.totalTaxesPaid)}
              </div>
            </div>
            {summary.totalPenaltiesPaid > 0 && (
              <div className={shared.card}>
                <div className={shared.cardLabel}>Early penalties</div>
                <div className={shared.cardValue}>
                  {formatDollars(summary.totalPenaltiesPaid)}
                </div>
              </div>
            )}
            <div className={shared.card}>
              <div className={shared.cardLabel}>Income after tax</div>
              <div className={shared.cardValue}>
                {formatDollars(summary.totalNetIncome)}
              </div>
            </div>
          </div>

          <div className={shared.chartToggle}>
            <ToggleButtonGroup
              type="radio"
              name="chartView"
              value={chartView}
              onChange={(v: ChartView) => setChartView(v)}
            >
              <ToggleButton
                id="view-income"
                value="income"
                variant="outline-primary"
              >
                Income
              </ToggleButton>
              <ToggleButton
                id="view-balances"
                value="balances"
                variant="outline-primary"
              >
                Balances
              </ToggleButton>
            </ToggleButtonGroup>
          </div>

          {/* Income sources bar chart */}
          {chartView === "income" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>Income each year</h2>
              <LazyChart height={380}>
                {({
                  Bar,
                  BarChart,
                  CartesianGrid,
                  Legend,
                  ReferenceLine,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <BarChart
                    data={rows}
                    margin={{ top: 10, right: 20, left: 10, bottom: 16 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="age"
                      label={{
                        value: "Age",
                        position: "insideBottom",
                        offset: -8,
                      }}
                    />
                    <YAxis tickFormatter={formatChartDollar} width={60} />
                    <Tooltip
                      formatter={tooltipFormatter}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      itemSorter={null}
                      wrapperStyle={{ paddingBottom: 12 }}
                    />
                    {inputs.strategy === "set_withdrawal_rate" && (
                      <ReferenceLine
                        y={inputs.desiredAnnualIncome}
                        stroke={CHART.ink}
                        strokeDasharray="6 3"
                        label={{
                          value: "Target",
                          position: "insideBottomLeft",
                          fontSize: 13,
                        }}
                      />
                    )}
                    {incomeBars.map(([source, dataKey]) => (
                      <Bar
                        key={source}
                        dataKey={dataKey}
                        name={SOURCES[source].name}
                        stackId="income"
                        fill={SOURCES[source].color}
                        stroke={CHART.gap}
                        strokeWidth={1}
                      />
                    ))}
                  </BarChart>
                )}
              </LazyChart>
              {rmdSurplusAge !== undefined && (
                <p className={shared.chartNote}>
                  From age {rmdSurplusAge}, required withdrawals push your
                  income above your target.
                </p>
              )}
            </div>
          )}

          {/* Account balances area chart */}
          {chartView === "balances" && (
            <div className={shared.chartWrap}>
              <h2 className={shared.chartTitle}>Account balances</h2>
              <LazyChart height={380}>
                {({
                  Area,
                  AreaChart,
                  CartesianGrid,
                  Legend,
                  Tooltip,
                  XAxis,
                  YAxis,
                }) => (
                  <AreaChart
                    data={rows}
                    margin={{ top: 10, right: 20, left: 10, bottom: 16 }}
                  >
                    <CartesianGrid vertical={false} />
                    <XAxis
                      dataKey="age"
                      label={{
                        value: "Age",
                        position: "insideBottom",
                        offset: -8,
                      }}
                    />
                    <YAxis tickFormatter={formatChartDollar} width={60} />
                    <Tooltip
                      formatter={tooltipFormatter}
                      contentStyle={tooltipStyle}
                      labelStyle={tooltipLabelStyle}
                    />
                    <Legend
                      verticalAlign="top"
                      align="left"
                      itemSorter={null}
                      wrapperStyle={{ paddingBottom: 12 }}
                    />
                    {balanceAreas.map(([source, dataKey]) => (
                      <Area
                        key={source}
                        type="monotone"
                        dataKey={dataKey}
                        name={SOURCES[source].name}
                        stackId="balances"
                        stroke={SOURCES[source].color}
                        fill={SOURCES[source].color}
                        fillOpacity={0.75}
                      />
                    ))}
                  </AreaChart>
                )}
              </LazyChart>
            </div>
          )}

          <div className={shared.actions}>
            <Button onClick={handleCSV}>Download CSV</Button>
            <Button
              variant="outline-primary"
              aria-expanded={showTable}
              onClick={() => setShowTable((v) => !v)}
            >
              {showTable ? "Hide" : "Show"} yearly table
            </Button>
          </div>

          {showTable && (
            <DataTable label="Each year">
              <thead>
                <tr>
                  <th>Age</th>
                  <th>Social Security</th>
                  {hasPensionData && <th>Pension</th>}
                  {hasOtherData && <th>Other</th>}
                  {has401kData && <th>401k and IRA</th>}
                  {hasBrokerageData && <th>Brokerage</th>}
                  {hasRothData && <th>Roth</th>}
                  {hasCashData && <th>Cash</th>}
                  <th>Before tax</th>
                  <th>Federal tax</th>
                  {hasPenaltyData && <th>Penalty</th>}
                  <th>After tax</th>
                  <th>Balance left</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.age}>
                    <td>{row.age}</td>
                    <td>{formatDollars(row.ssIncome)}</td>
                    {hasPensionData && (
                      <td>{formatDollars(row.pensionIncome)}</td>
                    )}
                    {hasOtherData && <td>{formatDollars(row.otherIncome)}</td>}
                    {has401kData && (
                      <td>{formatDollars(row.withdrawal401k)}</td>
                    )}
                    {hasBrokerageData && (
                      <td>{formatDollars(row.withdrawalBrokerage)}</td>
                    )}
                    {hasRothData && (
                      <td>{formatDollars(row.withdrawalRoth)}</td>
                    )}
                    {hasCashData && (
                      <td>{formatDollars(row.withdrawalCash)}</td>
                    )}
                    <td>{formatDollars(row.totalGrossIncome)}</td>
                    <td>{formatDollars(row.federalTax)}</td>
                    {hasPenaltyData && (
                      <td>{formatDollars(row.earlyWithdrawalPenalty)}</td>
                    )}
                    <td>{formatDollars(row.netIncome)}</td>
                    <td>{formatDollars(row.totalBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
        </section>
      </div>

      <Footer />
    </div>
  );
}

export default RetirementIncome;
