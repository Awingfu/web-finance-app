import { useState, useMemo } from "react";
import { Form, InputGroup } from "react-bootstrap";
import {
  Footer,
  Header,
  PhoneCollapse,
  ResultHeadline,
  TooltipOnHover,
} from "../../src/components";
import { formatDollars, formatStateValue, clamp } from "../../src/utils";
import {
  _401k_maximum_contribution_individual as K401_BASE,
  _401k_maximum_contribution_individual_over50 as K401_CATCHUP,
  _401k_maximum_contribution_individual_60_to_63 as K401_CATCHUP_60_TO_63,
  _IRA_maximum_contribution_individual as IRA_BASE,
  _IRA_maximum_contribution_individual_over50 as IRA_CATCHUP,
  maximum_HSA_contribution as HSA_SINGLE,
  maximum_HSA_contribution_family as HSA_FAMILY,
  TAX_YEAR,
} from "../../src/utils/constants";
import retirementStyles from "../../styles/Retirement.module.scss";
import shared from "../../styles/shared.module.scss";
import styles from "../../styles/MoneyFlow.module.scss";

// ─── Other limits ─────────────────────────────────────────────────────────────

const STARTER_EF = 1000;

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

// ─── Step Definitions ─────────────────────────────────────────────────────────

interface StepDef {
  title: string;
  subtitle: string;
  why: string;
  skippable: boolean;
  consumesAll: boolean; // takes all remaining surplus vs a fixed monthly amount
  neverDone: boolean;
}

const STEP_DEFS: StepDef[] = [
  {
    title: "Build a starter emergency fund",
    subtitle: "First $1,000 — your financial safety net",
    why: "One small unexpected expense shouldn't push you into high-interest debt. $1,000 covers most minor emergencies while you work on the rest of the plan.",
    skippable: false,
    consumesAll: false,
    neverDone: false,
  },
  {
    title: "Contribute to 401k up to employer match",
    subtitle: "Free money — an instant 50–100% return",
    why: "An employer match is an immediate guaranteed return. There is no investment that competes with it. Always capture the full match before anything else.",
    skippable: true,
    consumesAll: false,
    neverDone: false,
  },
  {
    title: "Pay off high-interest debt",
    subtitle: "Credit cards, payday loans — above ~7% APR",
    why: "High-interest debt costs more than markets reliably return. Paying off a 20% APR card is equivalent to a guaranteed 20% risk-free investment.",
    skippable: false,
    consumesAll: true,
    neverDone: false,
  },
  {
    title: "Build a full emergency fund",
    subtitle: "3–6 months of essential expenses",
    why: "A full cushion lets you survive job loss or major expenses without derailing your finances or going into debt. Choose 6 months if your income is variable.",
    skippable: false,
    consumesAll: true,
    neverDone: false,
  },
  {
    title: "Max your HSA",
    subtitle: "Triple tax advantage — the best account available",
    why: "HSA contributions are tax-deductible, grow tax-free, and withdraw tax-free for medical expenses. Invest the balance and reimburse yourself years later.",
    skippable: true,
    consumesAll: false,
    neverDone: false,
  },
  {
    title: "Max your IRA",
    subtitle: "Roth (or Traditional if income limits apply)",
    why: "An IRA gives you more investment choices and lower fees than most 401k plans, with the same tax-advantaged compounding. Roth grows and withdraws tax-free.",
    skippable: false,
    consumesAll: false,
    neverDone: false,
  },
  {
    title: "Max your 401k",
    subtitle: "Fill the full annual limit, beyond the match",
    why: "After maxing your IRA, go back to max the 401k. More tax-advantaged space, despite higher fees and fewer fund choices.",
    skippable: false,
    consumesAll: false,
    neverDone: false,
  },
  {
    title: "Pay off medium-interest debt",
    subtitle: "Student loans, auto loans — 4–7% APR",
    why: "At these rates, the math is close to market returns. Many people pay this off for the guaranteed return and peace of mind.",
    skippable: false,
    consumesAll: true,
    neverDone: false,
  },
  {
    title: "Invest and save for goals",
    subtitle: "Taxable brokerage, down payment, low-interest debt",
    why: "With all higher priorities covered, invest in a taxable brokerage for long-term wealth, save for a home, or pay down low-interest debt (mortgage, loans < 4%).",
    skippable: false,
    consumesAll: true,
    neverDone: true,
  },
];

// ─── Types ────────────────────────────────────────────────────────────────────

interface MoneyFlowInputs {
  currentMonth: number; // 1–12
  monthlyTakeHome: number;
  monthlyExpenses: number;
  emergencyFundBalance: number;
  emergencyFundTargetMonths: 3 | 6;
  has401kMatch: boolean;
  annualSalary: number;
  matchUpToPercent: number;
  currentContribPercent: number;
  highInterestDebtBalance: number;
  mediumInterestDebtBalance: number;
  hsaEligible: boolean;
  hsaCoverage: "single" | "family";
  hsaContributedThisYear: number;
  iraContributedThisYear: number;
  k401ContributedThisYear: number;
  age50Plus: boolean;
  age60To63: boolean; // only applies when age50Plus is on
}

type StepStatus = "done" | "current" | "future" | "skipped";

interface StepResult {
  status: StepStatus;
  allocation: number;
  progressPct: number | null;
  progressLabel: string | null;
  monthsToComplete: number | null;
  limitLabel: string | null;
  isAnnualCapped: boolean; // HSA, IRA, 401k — limited by calendar year
}

interface ComputeResult {
  surplus: number;
  stepResults: StepResult[];
  currentStepIndex: number | null; // index 0–8, null if all done or negative surplus
  allDone: boolean;
  negativeSurplus: boolean;
  monthsRemaining: number; // months left in the calendar year
}

// ─── Compute ──────────────────────────────────────────────────────────────────

function compute(inputs: MoneyFlowInputs): ComputeResult {
  const {
    currentMonth,
    monthlyTakeHome,
    monthlyExpenses,
    emergencyFundBalance,
    emergencyFundTargetMonths,
    has401kMatch,
    annualSalary,
    matchUpToPercent,
    currentContribPercent,
    highInterestDebtBalance,
    mediumInterestDebtBalance,
    hsaEligible,
    hsaCoverage,
    hsaContributedThisYear,
    iraContributedThisYear,
    k401ContributedThisYear,
    age50Plus,
    age60To63,
  } = inputs;

  const surplus = monthlyTakeHome - monthlyExpenses;
  const negativeSurplus = surplus <= 0;
  const monthsRemaining = Math.max(1, 13 - currentMonth);

  const iraLimit = age50Plus ? IRA_CATCHUP : IRA_BASE;
  const isHigherCatchup = age50Plus && age60To63;
  const k401Limit = isHigherCatchup
    ? K401_CATCHUP_60_TO_63
    : age50Plus
      ? K401_CATCHUP
      : K401_BASE;
  const hsaLimit = hsaCoverage === "family" ? HSA_FAMILY : HSA_SINGLE;
  const efTarget = emergencyFundTargetMonths * monthlyExpenses;

  // Monthly amounts needed for capped contribution steps
  const step1Need = Math.max(0, STARTER_EF - emergencyFundBalance);
  const step2Need = has401kMatch
    ? Math.max(
        0,
        (((matchUpToPercent - currentContribPercent) / 100) * annualSalary) /
          12,
      )
    : 0;
  const step5Need = hsaEligible
    ? Math.max(0, hsaLimit - hsaContributedThisYear) / monthsRemaining
    : 0;
  const step6Need =
    Math.max(0, iraLimit - iraContributedThisYear) / monthsRemaining;
  const step7Need =
    Math.max(0, k401Limit - k401ContributedThisYear) / monthsRemaining;

  // Limit labels
  const limitLabels: (string | null)[] = [
    `Target: ${formatDollars(STARTER_EF)}`,
    has401kMatch
      ? `Up to ${matchUpToPercent}% of salary · ${formatDollars((matchUpToPercent / 100) * annualSalary)} / yr`
      : null,
    null,
    `Target: ${formatDollars(efTarget)} (${emergencyFundTargetMonths} months)`,
    hsaEligible
      ? `${TAX_YEAR} limit: ${formatDollars(hsaLimit)} (${hsaCoverage})`
      : null,
    `${TAX_YEAR} limit: ${formatDollars(iraLimit)}${age50Plus ? " (50+ catch-up)" : ""}`,
    `${TAX_YEAR} limit: ${formatDollars(k401Limit)}${isHigherCatchup ? " (60–63 catch-up)" : age50Plus ? " (50+ catch-up)" : ""}`,
    null,
    null,
  ];

  // Done conditions
  const doneFlags = [
    emergencyFundBalance >= STARTER_EF,
    !has401kMatch || currentContribPercent >= matchUpToPercent,
    highInterestDebtBalance <= 0,
    emergencyFundBalance >= efTarget,
    !hsaEligible || hsaContributedThisYear >= hsaLimit,
    iraContributedThisYear >= iraLimit,
    k401ContributedThisYear >= k401Limit,
    mediumInterestDebtBalance <= 0,
    false, // step 9 never done
  ];

  const skippedFlags = [
    false,
    !has401kMatch,
    false,
    false,
    !hsaEligible,
    false,
    false,
    false,
    false,
  ];

  // Progress
  const progressData: { pct: number | null; label: string | null }[] = [
    {
      pct: Math.min(100, (emergencyFundBalance / STARTER_EF) * 100),
      label: `${formatDollars(emergencyFundBalance)} / ${formatDollars(STARTER_EF)}`,
    },
    {
      pct:
        has401kMatch && matchUpToPercent > 0
          ? Math.min(100, (currentContribPercent / matchUpToPercent) * 100)
          : null,
      label: has401kMatch
        ? `Contributing ${currentContribPercent}% of ${matchUpToPercent}% available match`
        : null,
    },
    {
      pct: null,
      label:
        highInterestDebtBalance > 0
          ? `${formatDollars(highInterestDebtBalance)} remaining`
          : null,
    },
    {
      pct:
        efTarget > 0
          ? Math.min(100, (emergencyFundBalance / efTarget) * 100)
          : 100,
      label: `${formatDollars(emergencyFundBalance)} / ${formatDollars(efTarget)}`,
    },
    {
      pct:
        hsaEligible && hsaLimit > 0
          ? Math.min(100, (hsaContributedThisYear / hsaLimit) * 100)
          : null,
      label: hsaEligible
        ? `${formatDollars(hsaContributedThisYear)} / ${formatDollars(hsaLimit)}`
        : null,
    },
    {
      pct:
        iraLimit > 0
          ? Math.min(100, (iraContributedThisYear / iraLimit) * 100)
          : 100,
      label: `${formatDollars(iraContributedThisYear)} / ${formatDollars(iraLimit)}`,
    },
    {
      pct:
        k401Limit > 0
          ? Math.min(100, (k401ContributedThisYear / k401Limit) * 100)
          : 100,
      label: `${formatDollars(k401ContributedThisYear)} / ${formatDollars(k401Limit)}`,
    },
    {
      pct: null,
      label:
        mediumInterestDebtBalance > 0
          ? `${formatDollars(mediumInterestDebtBalance)} remaining`
          : null,
    },
    { pct: null, label: null },
  ];

  // Monthly need per step (0 = consumesAll or done)
  const monthlyNeeds = [
    step1Need,
    step2Need,
    0,
    0,
    step5Need,
    step6Need,
    step7Need,
    0,
    0,
  ];

  // Walk and allocate
  let remaining = Math.max(0, surplus);
  let currentStepIndex: number | null = null;
  const allocations = new Array<number>(9).fill(0);

  for (let i = 0; i < 9; i++) {
    if (remaining <= 0) break;
    if (doneFlags[i] || skippedFlags[i]) continue;

    if (currentStepIndex === null) currentStepIndex = i;

    const def = STEP_DEFS[i];
    let alloc: number;
    if (def.consumesAll) {
      alloc = remaining;
      remaining = 0;
    } else {
      alloc = Math.min(remaining, monthlyNeeds[i]);
      remaining -= alloc;
    }
    allocations[i] = Math.round(alloc * 100) / 100;
  }

  const allDone = currentStepIndex === null && !negativeSurplus;

  // Build step results
  const stepResults: StepResult[] = STEP_DEFS.map((_, i) => {
    let status: StepStatus;
    if (skippedFlags[i]) status = "skipped";
    else if (doneFlags[i]) status = "done";
    else if (i === currentStepIndex) status = "current";
    else status = "future";

    const allocation = allocations[i];
    const { pct, label } = progressData[i];

    // months to complete
    const isAnnualCapped = i === 4 || i === 5 || i === 6;
    let monthsToComplete: number | null = null;
    if (!doneFlags[i] && !skippedFlags[i] && allocation > 0) {
      if (i === 0) monthsToComplete = Math.ceil(step1Need / allocation);
      else if (i === 2 && highInterestDebtBalance > 0)
        monthsToComplete = Math.ceil(highInterestDebtBalance / allocation);
      else if (i === 3) {
        const rem = Math.max(0, efTarget - emergencyFundBalance);
        if (rem > 0) monthsToComplete = Math.ceil(rem / allocation);
      } else if (i === 4 && step5Need > 0)
        monthsToComplete = Math.ceil(
          (step5Need * monthsRemaining) / allocation,
        );
      else if (i === 5 && step6Need > 0)
        monthsToComplete = Math.ceil(
          (step6Need * monthsRemaining) / allocation,
        );
      else if (i === 6 && step7Need > 0)
        monthsToComplete = Math.ceil(
          (step7Need * monthsRemaining) / allocation,
        );
      else if (i === 7 && mediumInterestDebtBalance > 0)
        monthsToComplete = Math.ceil(mediumInterestDebtBalance / allocation);
    }

    return {
      status,
      allocation,
      progressPct: pct,
      progressLabel: label,
      monthsToComplete,
      limitLabel: limitLabels[i],
      isAnnualCapped,
    };
  });

  return {
    surplus,
    stepResults,
    currentStepIndex,
    allDone,
    negativeSurplus,
    monthsRemaining,
  };
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmtMonths(n: number): string {
  if (n <= 1) return "~1 month";
  if (n < 24) return `~${Math.round(n)} months`;
  return `~${(n / 12).toFixed(1)} yrs`;
}

// ─── StepCard ─────────────────────────────────────────────────────────────────

interface StepCardProps {
  idx: number;
  def: StepDef;
  result: StepResult;
  isLast: boolean;
  monthsRemaining: number;
}

function StepCard({
  idx,
  def,
  result,
  isLast,
  monthsRemaining,
}: StepCardProps) {
  const {
    status,
    allocation,
    progressPct,
    progressLabel,
    monthsToComplete,
    limitLabel,
    isAnnualCapped,
  } = result;
  const isDimmed = status === "future" && allocation === 0;

  const circleClass =
    status === "done"
      ? styles.circleDone
      : status === "current"
        ? styles.circleCurrent
        : status === "skipped"
          ? styles.circleSkipped
          : styles.circleFuture;

  const allocationText = (() => {
    if (allocation <= 0 || status === "done" || status === "skipped")
      return null;
    if (idx === 1)
      return `Redirect ${formatDollars(allocation)}/mo to 401k to capture match`;
    if (idx === 8) return `${formatDollars(allocation)}/mo → ongoing`;
    if (isAnnualCapped && monthsToComplete !== null) {
      const canMax = monthsToComplete <= monthsRemaining;
      return canMax
        ? `${formatDollars(allocation)}/mo · on track to max by year-end`
        : `${formatDollars(allocation)}/mo · won't max this year at this rate`;
    }
    const base = `${formatDollars(allocation)}/mo allocated`;
    return monthsToComplete
      ? `${base} · ${fmtMonths(monthsToComplete)} to complete`
      : base;
  })();

  return (
    <div className={styles.stepRow}>
      <div className={styles.stepLeft}>
        <div className={`${styles.stepCircle} ${circleClass}`}>
          {status === "done" ? "✓" : status === "skipped" ? "–" : idx + 1}
        </div>
        {!isLast && <div className={styles.stepLine} />}
      </div>

      <div
        className={`${styles.stepContent} ${isDimmed ? styles.isDimmed : ""}`}
      >
        <div className={styles.stepHeader}>
          <div className={styles.stepTitle}>{def.title}</div>
          {status === "done" && (
            <span className={`${styles.badge} ${styles.badgeDone}`}>
              ✓ Done
            </span>
          )}
          {status === "current" && (
            <span className={`${styles.badge} ${styles.badgeCurrent}`}>
              → Next
            </span>
          )}
          {status === "skipped" && (
            <span className={`${styles.badge} ${styles.badgeSkipped}`}>
              N/A
            </span>
          )}
        </div>

        <div className={styles.stepSubtitle}>{def.subtitle}</div>
        <p className={styles.stepWhy}>{def.why}</p>

        {progressPct !== null && status !== "skipped" && (
          <>
            <div className={styles.progressWrap}>
              <div
                className={styles.progressFill}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            {progressLabel && (
              <div className={styles.progressLabel}>{progressLabel}</div>
            )}
          </>
        )}

        {status === "skipped" && progressLabel && (
          <div className={styles.progressLabel}>{progressLabel}</div>
        )}

        {limitLabel && <div className={styles.stepLimit}>{limitLabel}</div>}

        {allocationText && (
          <div className={styles.allocationLine}>{allocationText}</div>
        )}
      </div>
    </div>
  );
}

// ─── Defaults ─────────────────────────────────────────────────────────────────

const DEFAULT_INPUTS: MoneyFlowInputs = {
  currentMonth: new Date().getMonth() + 1,
  monthlyTakeHome: 5000,
  monthlyExpenses: 3500,
  emergencyFundBalance: 500,
  emergencyFundTargetMonths: 3,
  has401kMatch: true,
  annualSalary: 80000,
  matchUpToPercent: 6,
  currentContribPercent: 0,
  highInterestDebtBalance: 0,
  mediumInterestDebtBalance: 0,
  hsaEligible: false,
  hsaCoverage: "single",
  hsaContributedThisYear: 0,
  iraContributedThisYear: 0,
  k401ContributedThisYear: 0,
  age50Plus: false,
  age60To63: false,
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MoneyFlow() {
  const [inputs, setInputs] = useState<MoneyFlowInputs>(DEFAULT_INPUTS);

  const setField = <K extends keyof MoneyFlowInputs>(
    k: K,
    v: MoneyFlowInputs[K],
  ) => setInputs((prev) => ({ ...prev, [k]: v }));

  const result = useMemo(() => compute(inputs), [inputs]);
  const {
    surplus,
    stepResults,
    currentStepIndex,
    allDone,
    negativeSurplus,
    monthsRemaining,
  } = result;

  const currentStep =
    currentStepIndex !== null ? STEP_DEFS[currentStepIndex] : null;

  return (
    <div className={retirementStyles.container}>
      <Header titleName="Where Should My Money Go?" />

      <main className={retirementStyles.main}>
        <h1>Where should my money go?</h1>
        <p>
          A priority order for every spare dollar, from the r/personalfinance
          community on Reddit. Enter your situation to see your next step and
          how long each one takes.
        </p>
      </main>

      <div className={retirementStyles.content}>
        {/* ── FORM ──────────────────────────────────────────────────────────── */}
        <Form className={retirementStyles.form}>
          <h2 className={shared.sectionLabel}>Income and budget</h2>

          <Form.Check
            type="switch"
            id="age-50"
            label="I am age 50 or older (catch-up contribution limits)"
            checked={inputs.age50Plus}
            onChange={(e) => setField("age50Plus", e.target.checked)}
            className="mb-3"
          />
          {inputs.age50Plus && (
            <Form.Check
              type="switch"
              id="age-60-63"
              label="I turn 60, 61, 62, or 63 this year (higher 401k catch-up)"
              checked={inputs.age60To63}
              onChange={(e) => setField("age60To63", e.target.checked)}
              className="mb-3"
            />
          )}

          <Form.Label>Current month</Form.Label>
          <TooltipOnHover
            text="Used to calculate how many months remain in the year for annual contribution limits (HSA, IRA, 401k)."
            nest={
              <Form.Select
                className="mb-3"
                value={inputs.currentMonth}
                onChange={(e) =>
                  setField("currentMonth", parseInt(e.target.value))
                }
              >
                {MONTH_NAMES.map((name, i) => (
                  <option key={i + 1} value={i + 1}>
                    {name} ({13 - (i + 1)} mo left)
                  </option>
                ))}
              </Form.Select>
            }
          />
          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Monthly take-home pay</Form.Label>
              <TooltipOnHover
                text="Your monthly income after taxes and any pre-tax deductions (e.g., current 401k contributions already being taken out)."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.monthlyTakeHome)}
                      onChange={(e) =>
                        setField(
                          "monthlyTakeHome",
                          clamp(parseFloat(e.target.value), 0, 1_000_000),
                        )
                      }
                    />
                  </InputGroup>
                }
              />
            </div>
            <div className={shared.col}>
              <Form.Label>Monthly essential expenses</Form.Label>
              <TooltipOnHover
                text="Rent/mortgage, food, utilities, transportation, insurance, and minimum debt payments. Exclude discretionary spending."
                nest={
                  <InputGroup className="mb-1 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.monthlyExpenses)}
                      onChange={(e) =>
                        setField(
                          "monthlyExpenses",
                          clamp(parseFloat(e.target.value), 0, 1_000_000),
                        )
                      }
                    />
                  </InputGroup>
                }
              />
              <p className={shared.rateHint}>
                Surplus:{" "}
                <strong>
                  {surplus >= 0
                    ? formatDollars(surplus)
                    : `−${formatDollars(-surplus)}`}
                </strong>
              </p>
            </div>
          </div>

          <h2 className={shared.sectionLabel}>Emergency fund</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Full emergency fund target</Form.Label>
              <Form.Select
                className="mb-3"
                value={inputs.emergencyFundTargetMonths}
                onChange={(e) =>
                  setField(
                    "emergencyFundTargetMonths",
                    parseInt(e.target.value) as 3 | 6,
                  )
                }
              >
                <option value={3}>3 months</option>
                <option value={6}>6 months</option>
              </Form.Select>
            </div>
            <div className={shared.col}>
              <Form.Label>Current balance</Form.Label>
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.emergencyFundBalance)}
                  onChange={(e) =>
                    setField(
                      "emergencyFundBalance",
                      clamp(parseFloat(e.target.value), 0, 10_000_000),
                    )
                  }
                />
              </InputGroup>
            </div>
          </div>

          <h2 className={shared.sectionLabel}>Employer 401k match</h2>

          <Form.Check
            type="switch"
            id="has-match"
            label="My employer offers a 401k match"
            checked={inputs.has401kMatch}
            onChange={(e) => setField("has401kMatch", e.target.checked)}
            className={inputs.has401kMatch ? "mb-2" : "mb-3"}
          />

          {inputs.has401kMatch && (
            <div className={styles.conditionalSection}>
              <Form.Label>Base salary + 401k eligible bonus</Form.Label>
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
              </InputGroup>

              <div className={shared.twoCol}>
                <div className={shared.col}>
                  <Form.Label>Match up to</Form.Label>
                  <TooltipOnHover
                    text="The maximum % of your salary the employer will match. E.g., '6%' means they match up to 6% of your salary."
                    nest={
                      <InputGroup className="mb-3 w-100">
                        <Form.Control
                          type="number"
                          onWheel={(e) => e.currentTarget.blur()}
                          value={formatStateValue(inputs.matchUpToPercent)}
                          onChange={(e) =>
                            setField(
                              "matchUpToPercent",
                              clamp(parseFloat(e.target.value), 0, 100),
                            )
                          }
                        />
                        <InputGroup.Text>% of salary</InputGroup.Text>
                      </InputGroup>
                    }
                  />
                </div>
                <div className={shared.col}>
                  <Form.Label>Currently contributing</Form.Label>
                  <InputGroup className="mb-3 w-100">
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.currentContribPercent)}
                      onChange={(e) =>
                        setField(
                          "currentContribPercent",
                          clamp(parseFloat(e.target.value), 0, 100),
                        )
                      }
                    />
                    <InputGroup.Text>%</InputGroup.Text>
                  </InputGroup>
                </div>
              </div>
            </div>
          )}

          <h2 className={shared.sectionLabel}>Medium to high interest debt</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Medium-interest debt (4–7% APR)</Form.Label>
              <TooltipOnHover
                text="Student loans, auto loans, and personal loans between 4–7% APR."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.mediumInterestDebtBalance)}
                      onChange={(e) =>
                        setField(
                          "mediumInterestDebtBalance",
                          clamp(parseFloat(e.target.value), 0, 10_000_000),
                        )
                      }
                    />
                  </InputGroup>
                }
              />
            </div>
            <div className={shared.col}>
              <Form.Label>High-interest debt (&gt;7% APR)</Form.Label>
              <TooltipOnHover
                text="Credit cards, payday loans, and personal loans above ~7% APR. Do not include your mortgage."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.highInterestDebtBalance)}
                      onChange={(e) =>
                        setField(
                          "highInterestDebtBalance",
                          clamp(parseFloat(e.target.value), 0, 10_000_000),
                        )
                      }
                    />
                  </InputGroup>
                }
              />
            </div>
          </div>

          <h2 className={shared.sectionLabel}>HSA</h2>

          <Form.Check
            type="switch"
            id="hsa-eligible"
            label="I'm enrolled in an HSA-eligible health plan"
            checked={inputs.hsaEligible}
            onChange={(e) => setField("hsaEligible", e.target.checked)}
            className={inputs.hsaEligible ? "mb-2" : "mb-3"}
          />

          {inputs.hsaEligible && (
            <div className={styles.conditionalSection}>
              <div className={shared.twoCol}>
                <div className={shared.col}>
                  <Form.Label>Coverage</Form.Label>
                  <Form.Select
                    className="mb-3"
                    value={inputs.hsaCoverage}
                    onChange={(e) =>
                      setField(
                        "hsaCoverage",
                        e.target.value as "single" | "family",
                      )
                    }
                  >
                    <option value="single">
                      Single ({formatDollars(HSA_SINGLE)})
                    </option>
                    <option value="family">
                      Family ({formatDollars(HSA_FAMILY)})
                    </option>
                  </Form.Select>
                </div>
                <div className={shared.col}>
                  <Form.Label>Contributed this year</Form.Label>
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.hsaContributedThisYear)}
                      onChange={(e) =>
                        setField(
                          "hsaContributedThisYear",
                          clamp(parseFloat(e.target.value), 0, HSA_FAMILY),
                        )
                      }
                    />
                  </InputGroup>
                </div>
              </div>
            </div>
          )}

          <h2 className={shared.sectionLabel}>IRA and 401k (this year)</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>IRA contributed</Form.Label>
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.iraContributedThisYear)}
                  onChange={(e) =>
                    setField(
                      "iraContributedThisYear",
                      clamp(parseFloat(e.target.value), 0, IRA_CATCHUP),
                    )
                  }
                />
              </InputGroup>
            </div>
            <div className={shared.col}>
              <Form.Label>401k contributed</Form.Label>
              <TooltipOnHover
                text={`Your own employee contributions only (excludes employer match). Used to track progress toward the ${formatDollars(K401_BASE)} employee limit.`}
                nest={
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.k401ContributedThisYear)}
                      onChange={(e) =>
                        setField(
                          "k401ContributedThisYear",
                          clamp(parseFloat(e.target.value), 0, K401_CATCHUP),
                        )
                      }
                    />
                  </InputGroup>
                }
              />
            </div>
          </div>
        </Form>

        {/* ── LADDER ────────────────────────────────────────────────────────── */}
        <div role="region" aria-label="Results" className={shared.results}>
          {negativeSurplus ? (
            <ResultHeadline
              label="Each month, you're short by"
              value={formatDollars(-surplus)}
            >
              Before following these steps, close the gap by spending less or
              earning more.
            </ResultHeadline>
          ) : (
            <ResultHeadline
              label="Each month, you have"
              value={formatDollars(surplus)}
            >
              {allDone
                ? "You've finished every step. Keep investing it in a brokerage account, and put it toward your other goals."
                : currentStep &&
                  `Put it toward step ${(currentStepIndex ?? 0) + 1} first: ${currentStep.title}.`}
            </ResultHeadline>
          )}

          <PhoneCollapse label={`See all ${STEP_DEFS.length} steps`}>
            <div className={styles.ladder}>
              {STEP_DEFS.map((def, i) => (
                <StepCard
                  key={i}
                  idx={i}
                  def={def}
                  result={stepResults[i]}
                  isLast={i === STEP_DEFS.length - 1}
                  monthsRemaining={monthsRemaining}
                />
              ))}
            </div>

            <p className={shared.chartNote}>
              Based on the r/personalfinance{" "}
              <a
                href="https://www.reddit.com/r/personalfinance/wiki/commontopics"
                target="_blank"
                rel="noopener noreferrer"
              >
                Prime Directive
              </a>
              . HSA, IRA, and 401k monthly amounts are spread over the months
              remaining in the year from the selected month. State taxes and
              investment returns not included.
            </p>
          </PhoneCollapse>
        </div>
      </div>

      <Footer />
    </div>
  );
}
