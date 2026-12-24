import { useState } from "react";
import {
  Alert,
  Button,
  Form,
  Table,
  ToggleButton,
  ToggleButtonGroup,
} from "react-bootstrap";
import layout from "../styles/Retirement.module.scss";
import shared from "../styles/shared.module.scss";
import styles from "../styles/Paycheck.module.scss";
import {
  Footer,
  FormRow,
  FormRows,
  Header,
  NumberField,
  PhoneCollapse,
  ResultHeadline,
  SplitBar,
  TooltipOnHover,
} from "../src/components";
import {
  TAX_CLASSES,
  FREQUENCIES,
  ALL_FREQUENCIES,
  PAY_SCHEDULE,
} from "../src/utils/constants";
import {
  US_STATES_MAP,
  downloadCSV,
  formatCurrency,
  LOCAL_TAXES,
} from "../src/utils";
import { CHART } from "../src/utils/chartColors";
import { PAYROLL_LAST_UPDATED } from "../src/utils/withholdings_federal";
import {
  computePaycheck,
  convertAnnualAmountToPaySchedule,
  formatTaxRate,
  splitPaycheck,
} from "../src/utils/paycheck_utils";

/**
 * TODO:
 * 1. Create more advanced table
 *  - multiple states
 * 2. save info to local storage + clear data button -> so we don't lose data on refresh
 */

const PAY_SCHEDULE_TEXT: Partial<Record<PAY_SCHEDULE, string>> = {
  [PAY_SCHEDULE.BIWEEKLY]: "every two weeks",
  [PAY_SCHEDULE.SEMIMONTHLY]: "twice a month",
  [PAY_SCHEDULE.MONTHLY]: "every month",
};

const frequencyLabel = (frequency: FREQUENCIES) =>
  frequency === FREQUENCIES.ANNUM ? "Year" : frequency;

const percentOfPay = (...percents: number[]) => {
  const total = percents.reduce((sum, percent) => sum + percent, 0);
  return total > 0 ? `${total}% of pay` : "Not set";
};

/** 0.062 as "6.2%", without the trailing zeros formatTaxRate keeps */
const shortRate = (rate: number) => `${parseFloat(formatTaxRate(rate))}%`;

const describeRates = (rates: { marginal: number; effective: number }) => {
  const marginal = shortRate(rates.marginal);
  const effective = shortRate(rates.effective);
  return marginal === effective
    ? marginal
    : `${marginal} marginal, ${effective} effective`;
};

const taxColor = (name: string) => {
  if (name.startsWith("Federal")) return CHART.orange;
  if (name.startsWith("Social Security")) return CHART.blue;
  if (name.startsWith("Medicare")) return CHART.pink;
  return CHART.gold;
};

interface AmountRowProps {
  name: string;
  annual: number;
  paycheck: number;
  color?: string;
  note?: string;
}

const AmountRow = ({ name, annual, paycheck, color, note }: AmountRowProps) => (
  <tr>
    <th scope="row">
      {color && <span className={styles.dot} style={{ background: color }} />}
      <span>
        {name}
        {note && <small>{note}</small>}
      </span>
    </th>
    <td>{formatCurrency(annual)}</td>
    <td>{formatCurrency(paycheck)}</td>
  </tr>
);

function Paycheck() {
  // Form States
  const [salary, changeSalary] = useState(60000);
  const [bonus, changeBonus] = useState(0);
  const [bonusEligible, changeBonusEligible] = useState(false);

  const [paySchedule, changePaySchedule] = useState(PAY_SCHEDULE.BIWEEKLY);
  const [taxClass, changeTaxClass] = useState(TAX_CLASSES.SINGLE);
  const [usState, changeUSState] = useState(US_STATES_MAP["None"].abbreviation);
  const [localTaxes, setLocalTaxes] = useState<Record<string, boolean>>({});

  // Pre Tax
  const [t401kContribution, changeT401kContribution] = useState(0);
  const [tIRAContribution, changeTIRAContribution] = useState(0);

  const [medicalContribution, changeMedicalContribution] = useState(0);
  const [medicalContributionFrequency, changeMedicalContributionFrequency] =
    useState(FREQUENCIES.PAYCHECK);

  const [commuterContribution, changeCommuterContribution] = useState(0);
  const [commuterContributionFrequency, changeCommuterContributionFrequency] =
    useState(FREQUENCIES.PAYCHECK);

  const [hsaContribution, changeHSAContribution] = useState(0);
  const [hsaContributionFrequency, changeHSAContributionFrequency] = useState(
    FREQUENCIES.PAYCHECK,
  );

  const [otherPreTaxContribution, changeOtherPreTaxContribution] = useState(0);
  const [
    otherPreTaxContributionFrequency,
    changeOtherPreTaxContributionFrequency,
  ] = useState(FREQUENCIES.PAYCHECK);

  // Post Tax
  const [r401kContribution, changeR401kContribution] = useState(0);
  const [at401kContribution, changeAT401kContribution] = useState(0);
  const [rIRAContribution, changeRIRAContribution] = useState(0);
  const [sppContribution, changeSPPContribution] = useState(0);

  const [otherPostTaxContribution, changeOtherPostTaxContribution] =
    useState(0);
  const [
    otherPostTaxContributionFrequency,
    changeOtherPostTaxContributionFrequency,
  ] = useState(FREQUENCIES.PAYCHECK);

  // Derived calculations
  const results = computePaycheck({
    salary,
    bonus,
    bonusEligible,
    paySchedule,
    taxClass,
    usState,
    localTaxes,
    t401kContribution,
    tIRAContribution,
    medicalContribution,
    medicalContributionFrequency,
    commuterContribution,
    commuterContributionFrequency,
    hsaContribution,
    hsaContributionFrequency,
    otherPreTaxContribution,
    otherPreTaxContributionFrequency,
    r401kContribution,
    at401kContribution,
    rIRAContribution,
    sppContribution,
    otherPostTaxContribution,
    otherPostTaxContributionFrequency,
  });

  // Deductions entered as a dollar amount per paycheck, month, and so on
  const otherDeductions = [
    {
      id: "medical",
      label: "Medical insurance",
      amount: medicalContribution,
      setAmount: changeMedicalContribution,
      frequency: medicalContributionFrequency,
      setFrequency: changeMedicalContributionFrequency,
    },
    {
      id: "commuter",
      label: "Commuter benefits",
      amount: commuterContribution,
      setAmount: changeCommuterContribution,
      frequency: commuterContributionFrequency,
      setFrequency: changeCommuterContributionFrequency,
    },
    {
      id: "hsa",
      label: "HSA or FSA",
      amount: hsaContribution,
      setAmount: changeHSAContribution,
      frequency: hsaContributionFrequency,
      setFrequency: changeHSAContributionFrequency,
    },
    {
      id: "other-pre-tax",
      label: "Other, before tax",
      amount: otherPreTaxContribution,
      setAmount: changeOtherPreTaxContribution,
      frequency: otherPreTaxContributionFrequency,
      setFrequency: changeOtherPreTaxContributionFrequency,
    },
    {
      id: "other-post-tax",
      label: "Other, after tax",
      amount: otherPostTaxContribution,
      setAmount: changeOtherPostTaxContribution,
      frequency: otherPostTaxContributionFrequency,
      setFrequency: changeOtherPostTaxContributionFrequency,
    },
  ];
  const otherDeductionCount = otherDeductions.filter(
    (deduction) => deduction.amount > 0,
  ).length;

  const nonZeroRows = (map: Record<string, unknown[]>) =>
    Object.keys(map).filter((key) => map[key][0] !== 0);
  const preTaxRows = nonZeroRows(results.preTaxTableMap);
  const taxRows = nonZeroRows(results.taxTableMap);
  const postTaxRows = nonZeroRows(results.postTaxTableMap);
  const hasDeductions = preTaxRows.length + postTaxRows.length > 0;

  // All pay, bonus included. computePaycheck's own total leaves the bonus out
  // when contributions don't come from it.
  const grossPay_annual = salary + bonus;
  const grossPay_paycheck = convertAnnualAmountToPaySchedule(
    grossPay_annual,
    paySchedule,
  );
  const keptShare =
    grossPay_annual > 0 ? results.takeHomePay_annual / grossPay_annual : 0;

  const downloadPaycheckCSV = () => {
    const rows: (string | number)[][] = [
      ["Category", "Annual", `Paycheck - ${paySchedule}`],
      ["Gross Income", grossPay_annual, grossPay_paycheck],
    ];
    if (results.shouldRenderPreTaxDeductions) {
      rows.push(["Pre-Tax Deductions", "", ""]);
      Object.keys(results.preTaxTableMap)
        .filter((key) => results.preTaxTableMap[key][0] !== 0)
        .forEach((key) => {
          rows.push([
            key,
            -results.preTaxTableMap[key][0],
            -results.preTaxTableMap[key][1],
          ]);
        });
    }
    rows.push([
      "Taxable Pay",
      results.taxableIncome_annual,
      results.taxableIncome_paycheck,
    ]);
    rows.push(["Tax Withholdings", "", ""]);
    Object.keys(results.taxTableMap)
      .filter((key) => results.taxTableMap[key][0] !== 0)
      .forEach((key) => {
        rows.push([
          key,
          -results.taxTableMap[key][0],
          -results.taxTableMap[key][1],
        ]);
      });
    rows.push(["Net Pay", results.netPay_annual, results.netPay_paycheck]);
    if (results.shouldRenderPostTaxDeductions) {
      rows.push(["Post-Tax Deductions", "", ""]);
      Object.keys(results.postTaxTableMap)
        .filter((key) => results.postTaxTableMap[key][0] !== 0)
        .forEach((key) => {
          rows.push([
            key,
            -results.postTaxTableMap[key][0],
            -results.postTaxTableMap[key][1],
          ]);
        });
    }
    rows.push([
      "Take Home Pay",
      results.takeHomePay_annual,
      results.takeHomePay_paycheck,
    ]);
    downloadCSV("paycheck.csv", rows);
  };

  return (
    <div className={layout.container}>
      <Header titleName="Paycheck Calculator" />

      <main className={layout.main}>
        <h1>Paycheck calculator</h1>
        <p>Estimate your {PAYROLL_LAST_UPDATED} take-home pay.</p>
      </main>

      <div className={layout.content}>
        <Form className={layout.form}>
          <h2 className={shared.sectionLabel}>Income</h2>
          <div className={shared.twoCol}>
            <NumberField
              id="salary"
              className={shared.col}
              label="Annual salary"
              prefix="$"
              value={salary}
              onChange={changeSalary}
            />
            <NumberField
              id="bonus"
              className={shared.col}
              label="Annual bonus"
              prefix="$"
              value={bonus}
              onChange={changeBonus}
            />
          </div>
          {bonus > 0 && (
            <Form.Check
              id="bonus-eligible"
              className="mb-3"
              type="checkbox"
              label="Take 401k and other contributions from my bonus too"
              checked={bonusEligible}
              onChange={() => changeBonusEligible(!bonusEligible)}
            />
          )}
          <Form.Label id="pay-schedule-label">Paid</Form.Label>
          <div>
            <ToggleButtonGroup
              type="radio"
              name="pay-schedule"
              aria-labelledby="pay-schedule-label"
              value={paySchedule}
              onChange={(value: PAY_SCHEDULE) => changePaySchedule(value)}
            >
              {[
                PAY_SCHEDULE.BIWEEKLY,
                PAY_SCHEDULE.SEMIMONTHLY,
                PAY_SCHEDULE.MONTHLY,
              ].map((schedule) => (
                <ToggleButton
                  key={schedule}
                  id={`pay-schedule-${schedule}`}
                  value={schedule}
                  variant="outline-primary"
                >
                  {schedule}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </div>

          <h2 className={shared.sectionLabel}>Taxes</h2>
          <div className={shared.twoCol}>
            <Form.Group controlId="filing-status" className={shared.col}>
              <Form.Label>Filing status</Form.Label>
              <Form.Select
                value={taxClass}
                onChange={(e) => changeTaxClass(e.target.value as TAX_CLASSES)}
              >
                <option value={TAX_CLASSES.SINGLE}>Single</option>
                <option value={TAX_CLASSES.MARRIED_FILING_JOINTLY}>
                  Married filing jointly
                </option>
              </Form.Select>
            </Form.Group>
            <Form.Group controlId="us-state" className={shared.col}>
              <Form.Label>State</Form.Label>
              <Form.Select
                value={usState}
                onChange={(e) => {
                  changeUSState(e.target.value);
                  setLocalTaxes({});
                }}
              >
                {Object.keys(US_STATES_MAP).map((key) => (
                  <option key={key} value={key}>
                    {US_STATES_MAP[key].name}
                  </option>
                ))}
              </Form.Select>
            </Form.Group>
          </div>
          {results.localTaxKeys.length > 0 && (
            <fieldset className="mb-3">
              <legend className={styles.legend}>Local tax</legend>
              {results.localTaxKeys.map((key) => {
                const tax = LOCAL_TAXES[key];
                const checkbox = (
                  <Form.Check
                    key={key}
                    id={`local-tax-${key}`}
                    type="checkbox"
                    label={tax.name}
                    checked={!!localTaxes[key]}
                    onChange={() =>
                      setLocalTaxes((prev) => ({ ...prev, [key]: !prev[key] }))
                    }
                  />
                );
                return tax.tooltip ? (
                  <TooltipOnHover
                    key={key}
                    text={tax.tooltip}
                    nest={checkbox}
                  />
                ) : (
                  checkbox
                );
              })}
            </fieldset>
          )}
          {results.stateIsUnknown && (
            <Alert variant="danger">
              We don&apos;t have {US_STATES_MAP[usState].name}&apos;s state tax
              yet, so it&apos;s counted as $0.
            </Alert>
          )}

          <h2 className={shared.sectionLabel}>Savings and deductions</h2>
          <FormRows>
            <FormRow
              title="401k"
              value={percentOfPay(
                t401kContribution,
                r401kContribution,
                at401kContribution,
              )}
              hint="Each is a percentage of your gross pay, up to 90%. After-tax contributions are for a mega backdoor Roth."
            >
              <NumberField
                id="401k-traditional"
                label="Traditional"
                suffix="%"
                max={90}
                whole
                value={t401kContribution}
                onChange={changeT401kContribution}
              />
              <NumberField
                id="401k-roth"
                label="Roth"
                suffix="%"
                max={90}
                whole
                value={r401kContribution}
                onChange={changeR401kContribution}
              />
              <NumberField
                id="401k-after-tax"
                label="After-tax"
                suffix="%"
                max={90}
                whole
                value={at401kContribution}
                onChange={changeAT401kContribution}
              />
            </FormRow>
            <FormRow
              title="IRA"
              value={percentOfPay(tIRAContribution, rIRAContribution)}
              hint="Each is a percentage of your gross pay, up to 90%."
            >
              <NumberField
                id="ira-traditional"
                label="Traditional"
                suffix="%"
                max={90}
                whole
                value={tIRAContribution}
                onChange={changeTIRAContribution}
              />
              <NumberField
                id="ira-roth"
                label="Roth"
                suffix="%"
                max={90}
                whole
                value={rIRAContribution}
                onChange={changeRIRAContribution}
              />
            </FormRow>
            <FormRow
              title="Stock purchase plan"
              value={percentOfPay(sppContribution)}
              hint="A percentage of your gross pay, up to 90%."
            >
              <NumberField
                id="stock-purchase-plan"
                label="Contribution"
                suffix="%"
                max={90}
                whole
                value={sppContribution}
                onChange={changeSPPContribution}
              />
            </FormRow>
            <FormRow
              title="Insurance, HSA and other"
              value={
                otherDeductionCount > 0
                  ? `${otherDeductionCount} set`
                  : "Not set"
              }
            >
              {otherDeductions.map((deduction) => (
                <div key={deduction.id} className={styles.deduction}>
                  <NumberField
                    id={deduction.id}
                    label={deduction.label}
                    prefix="$"
                    value={deduction.amount}
                    onChange={deduction.setAmount}
                  />
                  <Form.Select
                    aria-label={`${deduction.label}: how often`}
                    value={deduction.frequency}
                    onChange={(e) =>
                      deduction.setFrequency(e.target.value as FREQUENCIES)
                    }
                  >
                    {ALL_FREQUENCIES.map((key) => {
                      const frequency =
                        FREQUENCIES[key as keyof typeof FREQUENCIES];
                      return (
                        <option key={key} value={frequency}>
                          per {frequencyLabel(frequency).toLowerCase()}
                        </option>
                      );
                    })}
                  </Form.Select>
                </div>
              ))}
            </FormRow>
          </FormRows>
        </Form>

        <section aria-label="Results" className={shared.results}>
          <ResultHeadline
            label={`Take-home pay, ${PAY_SCHEDULE_TEXT[paySchedule]}`}
            value={formatCurrency(results.takeHomePay_paycheck)}
          >
            You take home {Math.round(keptShare * 100)}% of your pay, or{" "}
            {formatCurrency(results.takeHomePay_annual)} a year.
          </ResultHeadline>

          <SplitBar parts={splitPaycheck(results)} />

          <PhoneCollapse label="See the full breakdown">
            <Table className={styles.breakdown}>
              <thead>
                <tr>
                  <td></td>
                  <th scope="col">Per year</th>
                  <th scope="col">Per paycheck</th>
                </tr>
              </thead>
              <tbody>
                <AmountRow
                  name="Gross pay"
                  annual={grossPay_annual}
                  paycheck={grossPay_paycheck}
                />
                {preTaxRows.length > 0 && (
                  <tr className={styles.group}>
                    <th colSpan={3}>Before-tax deductions</th>
                  </tr>
                )}
                {preTaxRows.map((name) => (
                  <AmountRow
                    key={name}
                    name={name}
                    color={CHART.purple}
                    annual={-results.preTaxTableMap[name][0]}
                    paycheck={-results.preTaxTableMap[name][1]}
                  />
                ))}
                {preTaxRows.length > 0 && (
                  <AmountRow
                    name="Taxable pay"
                    annual={results.taxableIncome_annual}
                    paycheck={results.taxableIncome_paycheck}
                  />
                )}
                {hasDeductions && taxRows.length > 0 && (
                  <tr className={styles.group}>
                    <th colSpan={3}>Taxes</th>
                  </tr>
                )}
                {taxRows.map((name) => {
                  const [annual, paycheck, rates] = results.taxTableMap[name];
                  return (
                    <AmountRow
                      key={name}
                      name={name.replace(" Withholding", " tax")}
                      color={taxColor(name)}
                      annual={-annual}
                      paycheck={-paycheck}
                      note={rates && describeRates(rates)}
                    />
                  );
                })}
                {postTaxRows.length > 0 && (
                  <>
                    <AmountRow
                      name="Pay after tax"
                      annual={results.netPay_annual}
                      paycheck={results.netPay_paycheck}
                    />
                    <tr className={styles.group}>
                      <th colSpan={3}>After-tax deductions</th>
                    </tr>
                  </>
                )}
                {postTaxRows.map((name) => (
                  <AmountRow
                    key={name}
                    name={name}
                    color={CHART.purple}
                    annual={-results.postTaxTableMap[name][0]}
                    paycheck={-results.postTaxTableMap[name][1]}
                  />
                ))}
              </tbody>
              <tfoot>
                <AmountRow
                  name="Take-home pay"
                  color={CHART.green}
                  annual={results.takeHomePay_annual}
                  paycheck={results.takeHomePay_paycheck}
                />
                {results.isSocialSecurityMaxed && (
                  <tr>
                    <th scope="row">
                      Take-home pay after maxing Social Security
                      {results.socialSecurityMaxedIcon}
                    </th>
                    <td></td>
                    <td>
                      {formatCurrency(
                        results.takeHomePay_paycheck +
                          results.socialSecurityWithholding_paycheck,
                      )}
                    </td>
                  </tr>
                )}
              </tfoot>
            </Table>
            <div className={shared.actions}>
              <Button onClick={downloadPaycheckCSV}>Download CSV</Button>
            </div>
          </PhoneCollapse>

          {results.isSocialSecurityMaxed && (
            <p className={styles.footnote}>{results.socialSecurityMaxedNote}</p>
          )}
          {results.stateIsEstimate && (
            <p className={styles.footnote}>
              {results.stateEstimateIcon} State tax is estimated from income tax
              brackets and the standard deduction. The FAQ explains how.
            </p>
          )}
          {results.contributionLimitAlerts.map((message) => (
            <p key={message} className={styles.footnote}>
              {message}
            </p>
          ))}
        </section>
      </div>
      <Footer />
    </div>
  );
}

export default Paycheck;
