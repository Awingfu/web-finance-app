import { useState, useMemo, FormEvent, Fragment, JSX } from "react";
import {
  Alert,
  Button,
  Form,
  FormGroup,
  InputGroup,
  Table,
} from "react-bootstrap";
import {
  Footer,
  Header,
  PhoneCollapse,
  ResultHeadline,
  TooltipOnHover,
} from "../../src/components";
import {
  downloadCSV,
  formatCurrency,
  formatDollars,
  formatPercent,
  formatStateValue,
  RetirementTable,
  RetirementTableRow,
  RetirementTableStrategy,
} from "../../src/utils";
import {
  _401k_maximum_contribution_individual,
  _401k_maximum_contribution_total,
  _401k_numbers_last_updated,
} from "../../src/utils/constants";
import styles from "../../styles/Retirement.module.scss";
import shared from "../../styles/shared.module.scss";
import { RetirementState, PreferencesState } from "../../src/utils/types";

const payPeriodAlreadyPassedIcon = "\u203E"; // overline
const payPeriodAlreadyPassedText =
  payPeriodAlreadyPassedIcon + " Pay period has already passed";
const maxNotReachedIcon = "\u2020"; // dagger
const _401kMaxNotReachedNote =
  maxNotReachedIcon +
  " If your employer limits your 401k contribution, bump the last contribution up in order to max your 401k.";
const _401kMaxReachedWithAutoCapNote =
  maxNotReachedIcon +
  " Since your employer limits your 401k contribution, set your contribution to the percentage shown — your plan will cap it, and the actual contribution will be the percentage shown in parentheses.";
const maxReachedEarlyIcon = "\u2021"; // double dagger
const _401kMaxReachedEarlyNote =
  maxReachedEarlyIcon +
  " You will reach your maximum contribution early even with minimum matching available. Future contributions for the year will not be possible if your employer limits your contributions";

/**
 * Future Goals
 * 1. New inputs: One time bonus and new salary (raise) and which paycheck they apply to
 */
function RetirementSavings() {
  const [retirement, setRetirement] = useState<RetirementState>({
    salary: 60000,
    max401kIndividualAmount: _401k_maximum_contribution_individual,
    max401kTotalAmount: _401k_maximum_contribution_total,
    numberOfPayPeriods: 24,
    numberOfPayPeriodsSoFar: 0,
    individualContributionAmountSoFar: 0,
    employerContributionAmountSoFar: 0,
    individualContributionAfterTaxAmountSoFar: 0,
    minIndividualContributionPercent: 6,
    maxContributionPercent: 90,
    employerMatchBasePercent: 0,
    employerMatchPercent: 0,
    employerMatchUpToPercent: 6,
  });

  const [preferences, setPreferences] = useState<PreferencesState>({
    automaticallyCap401k: false,
    contributionStrategy: RetirementTableStrategy.FRONTLOAD,
    addExistingContributions: false,
    update401kLimits: false,
    showEmployerMatch: false,
    showMegaBackdoor: false,
    prioritizeMegaBackdoor: false,
  });

  const table = useMemo(
    () =>
      new RetirementTable({
        ...retirement,
        payPeriodAlreadyPassedIcon: "\u203E",
        maxNotReachedIcon: "\u2020",
        maxReachedEarlyIcon: "\u2021",
        ...preferences,
      }),
    [retirement, preferences],
  );

  const setRetirementValue = (key: string, value: number) => {
    setRetirement((prev) => ({ ...prev, [key]: value }));
  };

  const setPreferenceValue = (
    key: string,
    value: boolean | RetirementTableStrategy,
  ) => {
    setPreferences((prev) => ({ ...prev, [key]: value }));
  };

  const updateAmount = (
    e: FormEvent<HTMLElement>,
    key: string,
    min: number = 0,
    max: number = 1000000000,
  ) => {
    let value = parseFloat((e.target as HTMLInputElement).value);
    if (isNaN(value) || value < min) {
      value = min;
    } else if (value > max) {
      value = max;
    }
    if (
      key === "numberOfPayPeriods" &&
      value <= retirement.numberOfPayPeriodsSoFar
    ) {
      setRetirementValue("numberOfPayPeriodsSoFar", value - 1);
      if (value === 1) {
        setAmountsSoFarToZero();
      }
    }
    if (key === "numberOfPayPeriodsSoFar") {
      if (value === 0) {
        setAmountsSoFarToZero();
      }
    }
    setRetirementValue(key, value);
  };

  const updateContribution = (
    e: FormEvent<HTMLElement>,
    key: string,
    min: number = 0,
    max: number = 100,
    allowDecimal: boolean = false,
  ) => {
    const inputValue = (e.target as HTMLInputElement).value;
    let value = allowDecimal
      ? Math.round(parseFloat(inputValue) * 100) / 100
      : parseInt(inputValue);
    if (isNaN(value) || value < min) {
      value = min;
    } else if (value > max) {
      value = max;
    }
    setRetirementValue(key, value);
  };

  const updateToggle = (e: FormEvent<HTMLElement>, key: string) => {
    setPreferenceValue(key, (e.target as HTMLInputElement).checked);
  };

  const alerts: { [key: string]: boolean } = {
    payPeriodAlreadyPassed: retirement.numberOfPayPeriodsSoFar > 0,
    _401kMaxReachedEarly: table.maxReachedEarly,
    _401kMaxNotReached: table.maxNotReached,
    _401kMaxReachedWithAutoCap: table.maxReachedWithAutomaticCap,
  };

  const lastTableRow = table.getTable()[retirement.numberOfPayPeriods - 1];
  const autoCapDisplayedPct = Math.round(
    lastTableRow.contributionFraction * 100,
  );
  const autoCapRealPct =
    lastTableRow.payPerPayPeriod > 0
      ? (
          (lastTableRow.contributionAmount / lastTableRow.payPerPayPeriod) *
          100
        ).toFixed(2)
      : null;
  const autoCapNote = autoCapRealPct
    ? `${maxNotReachedIcon} Since your employer limits your 401k contribution, set your contribution to ${autoCapDisplayedPct}% — your plan will cap it, and the actual contribution will be ${autoCapRealPct}%.`
    : _401kMaxReachedWithAutoCapNote;

  const alertMessages: { [key: string]: string } = {
    payPeriodAlreadyPassed: payPeriodAlreadyPassedText,
    _401kMaxReachedEarly: _401kMaxReachedEarlyNote,
    _401kMaxNotReached: _401kMaxNotReachedNote,
    _401kMaxReachedWithAutoCap: autoCapNote,
  };

  const generatedAlerts = Object.keys(alerts).reduce(
    (acc: { [key: string]: JSX.Element }, alertKey) => {
      if (alerts[alertKey]) {
        acc[alertKey] = (
          <Alert variant="secondary">{alertMessages[alertKey]}</Alert>
        );
      }
      return acc;
    },
    {},
  );

  const lastPeriod = table.getTable()[retirement.numberOfPayPeriods - 1];
  const contributed = lastPeriod.cumulativeIndividualAmount;

  const setAmountsSoFarToZero = () => {
    setRetirementValue("individualContributionAmountSoFar", 0);
    setRetirementValue("employerContributionAmountSoFar", 0);
    setRetirementValue("individualContributionAfterTaxAmountSoFar", 0);
  };

  const download401kCSV = () => {
    const headers: string[] = [
      "Pay Period",
      "Gross Pay ($)",
      "Contribution (%)",
      "Contribution ($)",
    ];
    if (preferences.showEmployerMatch)
      headers.push("Employer Contribution ($)");
    if (preferences.showMegaBackdoor) {
      headers.push("After-Tax Contribution (%)", "After-Tax Contribution ($)");
    }
    headers.push("Cumulative ($)");

    const rows: (string | number)[][] = [headers];
    table.getTable().forEach((row: RetirementTableRow) => {
      const dataRow: (string | number)[] = [
        row.rowKey,
        row.payPerPayPeriod,
        Math.round(row.contributionFraction * 100),
        row.contributionAmount,
      ];
      if (preferences.showEmployerMatch) dataRow.push(row.employerAmount);
      if (preferences.showMegaBackdoor) {
        dataRow.push(Math.round(row.afterTaxPercent * 100), row.afterTaxAmount);
      }
      dataRow.push(row.cumulativeAmountTotal);
      rows.push(dataRow);
    });

    const lastRow = table.getTable()[retirement.numberOfPayPeriods - 1];
    const totalsRow: (string | number)[] = [
      "Total",
      table.salaryRemaining,
      "",
      lastRow.cumulativeIndividualAmount,
    ];
    if (preferences.showEmployerMatch)
      totalsRow.push(lastRow.cumulativeEmployerAmount);
    if (preferences.showMegaBackdoor) {
      totalsRow.push("", lastRow.cumulativeAfterTaxAmount);
    }
    totalsRow.push(lastRow.cumulativeAmountTotal);
    rows.push(totalsRow);

    downloadCSV("401k-optimizer.csv", rows);
  };

  const set401kLimitsToDefault = () => {
    setRetirementValue(
      "max401kIndividualAmount",
      _401k_maximum_contribution_individual,
    );
    setRetirementValue("max401kTotalAmount", _401k_maximum_contribution_total);
  };

  const setEmployerMatchToDefault = () => {
    setRetirementValue("employerMatchBasePercent", 0);
    setRetirementValue("changeEmployerMatchPercent", 0);
  };

  return (
    <div className={styles.container}>
      <Header titleName="401k Optimizer" />

      <main className={styles.main}>
        <h1>401k optimizer</h1>
        <p>
          Plan how much to put in your 401k from each paycheck, so you reach the
          yearly limit and still get your employer&apos;s match.
        </p>
      </main>

      <div className={styles.content}>
        <Form className={styles.form}>
          <Form.Label>Contribution strategy</Form.Label>
          <InputGroup className="mb-3 w-100">
            <Form.Select
              onChange={(e) =>
                setPreferenceValue(
                  "contributionStrategy",
                  e.target.value as RetirementTableStrategy,
                )
              }
            >
              <option key="frontload" value={RetirementTableStrategy.FRONTLOAD}>
                {RetirementTableStrategy.FRONTLOAD}
              </option>
              <option key="equal" value={RetirementTableStrategy.EQUAL}>
                {RetirementTableStrategy.EQUAL}
              </option>
              <option key="backload" value={RetirementTableStrategy.BACKLOAD}>
                {RetirementTableStrategy.BACKLOAD}
              </option>
            </Form.Select>
          </InputGroup>

          <Form.Label>Annual salary</Form.Label>
          <InputGroup className="mb-3 w-100">
            <InputGroup.Text>$</InputGroup.Text>
            <Form.Control
              type="number"
              onWheel={(e) => e.currentTarget.blur()}
              value={formatStateValue(retirement.salary)}
              onChange={(e) => updateAmount(e, "salary")}
            />
          </InputGroup>

          <Form.Label>Number of pay periods this year</Form.Label>
          <InputGroup className="mb-3 w-100">
            <Form.Control
              type="number"
              onWheel={(e) => e.currentTarget.blur()}
              value={formatStateValue(retirement.numberOfPayPeriods)}
              onChange={(e) => updateAmount(e, "numberOfPayPeriods", 1, 260)}
            />
          </InputGroup>

          <Form.Label>Minimum desired paycheck contribution</Form.Label>
          <TooltipOnHover
            text="% of income between 0 and 100. Set this to ensure your employer will match your contributions if they calculate the match based on each pay period instead of the whole year."
            nest={
              <InputGroup className="mb-3 w-100">
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(
                    retirement.minIndividualContributionPercent,
                  )}
                  onChange={(e) =>
                    updateContribution(
                      e,
                      "minIndividualContributionPercent",
                      0,
                      100,
                    )
                  }
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
            }
          />

          <Form.Label>Maximum paycheck contribution</Form.Label>
          <TooltipOnHover
            text="% of income between 0 and 100. This is the maximum amount you are comfortable or allowed to contribute."
            nest={
              <InputGroup className="mb-3 w-100">
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(retirement.maxContributionPercent)}
                  onChange={(e) =>
                    updateContribution(e, "maxContributionPercent")
                  }
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
            }
          />

          <TooltipOnHover
            text="Check this if your 401k automatically limits individual contributions."
            nest={
              <InputGroup className="mb-2">
                <Form.Check
                  type="checkbox"
                  onChange={(e) => updateToggle(e, "automaticallyCap401k")}
                  label="401k limits contributions"
                  checked={preferences.automaticallyCap401k}
                />
              </InputGroup>
            }
          />

          <TooltipOnHover
            text="Check this to add contributions in past pay periods in the year."
            nest={
              <InputGroup className="mb-2">
                <Form.Check
                  type="checkbox"
                  onChange={(e) => updateToggle(e, "addExistingContributions")}
                  label="Add existing contributions"
                  checked={preferences.addExistingContributions}
                />
              </InputGroup>
            }
          />
          {preferences.addExistingContributions && (
            <FormGroup>
              <Form.Label>Number of pay periods so far</Form.Label>
              <InputGroup className="mb-3 w-100">
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(retirement.numberOfPayPeriodsSoFar)}
                  onChange={(e) =>
                    updateAmount(
                      e,
                      "numberOfPayPeriodsSoFar",
                      0,
                      retirement.numberOfPayPeriods - 1,
                    )
                  }
                />
              </InputGroup>

              <Form.Label>Amount contributed to 401k so far</Form.Label>
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  disabled={retirement.numberOfPayPeriodsSoFar === 0}
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(
                    retirement.individualContributionAmountSoFar,
                  )}
                  onChange={(e) =>
                    updateAmount(
                      e,
                      "individualContributionAmountSoFar",
                      0,
                      retirement.max401kIndividualAmount,
                    )
                  }
                />
              </InputGroup>
            </FormGroup>
          )}

          <TooltipOnHover
            text="This tool does not limit employer contributions to the total 401k limit."
            nest={
              <InputGroup className="mb-2">
                <Form.Check
                  type="checkbox"
                  onChange={(e) => updateToggle(e, "showEmployerMatch")}
                  label="Employer contributions"
                  checked={preferences.showEmployerMatch}
                />
              </InputGroup>
            }
          />
          {preferences.showEmployerMatch && (
            <FormGroup>
              {preferences.addExistingContributions && (
                <>
                  <Form.Label>Employer contributions so far</Form.Label>
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      disabled={retirement.numberOfPayPeriodsSoFar === 0}
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        retirement.employerContributionAmountSoFar,
                      )}
                      onChange={(e) =>
                        updateAmount(
                          e,
                          "employerContributionAmountSoFar",
                          0,
                          retirement.max401kTotalAmount -
                            retirement.max401kIndividualAmount,
                        )
                      }
                    />
                  </InputGroup>
                </>
              )}

              <Form.Label>Employer 401k base contribution</Form.Label>
              <TooltipOnHover
                text="This is how much your employer contributes regardless of your contributions."
                nest={
                  <InputGroup className="mb-3 w-100">
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        retirement.employerMatchBasePercent,
                      )}
                      onChange={(e) =>
                        updateContribution(
                          e,
                          "employerMatchBasePercent",
                          0,
                          100,
                          true,
                        )
                      }
                    />
                    <InputGroup.Text>%</InputGroup.Text>
                  </InputGroup>
                }
              />
              <Form.Label>Employer 401k match</Form.Label>
              <TooltipOnHover
                text="This is how much your employer contributes dependent on your contributions."
                nest={
                  <div className={styles.inlineGroup}>
                    <InputGroup>
                      <Form.Control
                        type="number"
                        onWheel={(e) => e.currentTarget.blur()}
                        value={formatStateValue(
                          retirement.employerMatchPercent,
                        )}
                        onChange={(e) =>
                          updateContribution(
                            e,
                            "employerMatchPercent",
                            0,
                            500,
                            true,
                          )
                        }
                      />
                      <InputGroup.Text>%</InputGroup.Text>
                    </InputGroup>
                    <p>up to</p>
                    <InputGroup>
                      <Form.Control
                        type="number"
                        onWheel={(e) => e.currentTarget.blur()}
                        value={formatStateValue(
                          retirement.employerMatchUpToPercent,
                        )}
                        onChange={(e) =>
                          updateContribution(
                            e,
                            "employerMatchUpToPercent",
                            0,
                            100,
                            true,
                          )
                        }
                      />
                      <InputGroup.Text>%</InputGroup.Text>
                    </InputGroup>
                  </div>
                }
              />
            </FormGroup>
          )}

          <TooltipOnHover
            text="A.K.A. Mega Backdoor Roth. This tool assumes your plan cannot limit this amount and may round down the after-tax contribution."
            nest={
              <InputGroup className="mb-2">
                <Form.Check
                  type="checkbox"
                  onChange={(e) => {
                    updateToggle(e, "showMegaBackdoor");
                    if (preferences.showMegaBackdoor) {
                      setPreferenceValue("prioritizeMegaBackdoor", false);
                    }
                  }}
                  label="Show after-tax 401k"
                  checked={preferences.showMegaBackdoor}
                />
              </InputGroup>
            }
          />
          {preferences.showMegaBackdoor && (
            <TooltipOnHover
              text="When enabled, each paycheck contributes the minimum needed for employer match, then fills remaining capacity with after-tax (mega backdoor). Once the after-tax max is reached, reverts to the selected strategy for individual pre-tax contributions."
              nest={
                <InputGroup className="mb-2">
                  <Form.Check
                    type="checkbox"
                    onChange={(e) => updateToggle(e, "prioritizeMegaBackdoor")}
                    label="Prioritize mega backdoor"
                    checked={preferences.prioritizeMegaBackdoor}
                  />
                </InputGroup>
              }
            />
          )}
          {preferences.addExistingContributions &&
            preferences.showMegaBackdoor && (
              <>
                <Form.Label>After-tax contributions so far</Form.Label>
                <InputGroup className="mb-3 w-100">
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    disabled={retirement.numberOfPayPeriodsSoFar === 0}
                    type="number"
                    onWheel={(e) => e.currentTarget.blur()}
                    value={formatStateValue(
                      retirement.individualContributionAfterTaxAmountSoFar,
                    )}
                    onChange={(e) =>
                      updateAmount(
                        e,
                        "individualContributionAfterTaxAmountSoFar",
                        0,
                        table.maxAfterTaxAmount,
                      )
                    }
                  />
                </InputGroup>
              </>
            )}
          {preferences.showMegaBackdoor && (
            <>
              <Form.Label>Estimated maximum employer contribution</Form.Label>
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  disabled={true}
                  type="number"
                  value={table.maxEmployerAmount}
                />
              </InputGroup>
              <Form.Label>Maximum after-tax contribution</Form.Label>
              <TooltipOnHover
                text={`This is the result of (Total - Individual - Employer) Contribution Maximums = ${retirement.max401kTotalAmount} - ${retirement.max401kIndividualAmount} - ${table.maxEmployerAmount}.`}
                nest={
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      disabled={true}
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={table.maxAfterTaxAmount}
                    />
                  </InputGroup>
                }
              />
            </>
          )}

          <InputGroup className="mb-2">
            <Form.Check
              type="checkbox"
              onChange={(e) => updateToggle(e, "update401kLimits")}
              label="Update 401k limits"
              checked={preferences.update401kLimits}
            />
          </InputGroup>
          {preferences.update401kLimits && (
            <>
              <Form.Label>401k maximum for individual contribution</Form.Label>
              <TooltipOnHover
                text={`The maximum in ${_401k_numbers_last_updated} is $${_401k_maximum_contribution_individual}.`}
                nest={
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(
                        retirement.max401kIndividualAmount,
                      )}
                      onChange={(e) =>
                        updateAmount(e, "max401kIndividualAmount")
                      }
                    />
                  </InputGroup>
                }
              />
            </>
          )}
          {preferences.update401kLimits && preferences.showMegaBackdoor && (
            <>
              <Form.Label>401k total maximum</Form.Label>
              <TooltipOnHover
                text={`The maximum in ${_401k_numbers_last_updated} is $${_401k_maximum_contribution_total}.`}
                nest={
                  <InputGroup className="mb-3 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(retirement.max401kTotalAmount)}
                      onChange={(e) => updateAmount(e, "max401kTotalAmount")}
                    />
                  </InputGroup>
                }
              />
            </>
          )}
        </Form>

        <section aria-label="Results" className={shared.results}>
          <ResultHeadline
            label="By the end of the year, you'll put in"
            value={formatDollars(contributed)}
          >
            {contributed >= retirement.max401kIndividualAmount
              ? `That reaches the ${formatDollars(retirement.max401kIndividualAmount)} limit.`
              : `That's ${formatDollars(retirement.max401kIndividualAmount - contributed)} under the ${formatDollars(retirement.max401kIndividualAmount)} limit.`}
            {lastPeriod.cumulativeAmountTotal > contributed &&
              ` With employer and after-tax contributions, the total is ${formatDollars(lastPeriod.cumulativeAmountTotal)}.`}
          </ResultHeadline>

          {Object.values(generatedAlerts).map((alert, index) => (
            <Fragment key={index}>{alert}</Fragment>
          ))}

          <PhoneCollapse label="See every paycheck">
            <Table hover responsive size="sm">
              <thead>
                <tr>
                  <th>Paycheck</th>
                  <th>Gross pay</th>
                  <th>Rate</th>
                  <th>You put in</th>
                  {preferences.showEmployerMatch && <th>Employer</th>}
                  {preferences.showMegaBackdoor && <th>After-tax rate</th>}
                  {preferences.showMegaBackdoor && <th>After-tax</th>}
                  <th>Total so far</th>
                </tr>
              </thead>
              <tbody>
                {table.getTable().map((row: RetirementTableRow) => (
                  <tr key={row.rowKey}>
                    <td>{row.rowKey}</td>
                    <td>{formatCurrency(row.payPerPayPeriod)}</td>
                    <td>
                      {(() => {
                        if (row.payPerPayPeriod <= 0)
                          return formatPercent(row.contributionFraction);

                        const impliedAmount =
                          row.contributionFraction * row.payPerPayPeriod;
                        const realPct =
                          (row.contributionAmount / row.payPerPayPeriod) * 100;

                        if (impliedAmount - row.contributionAmount >= 0.005) {
                          // ceiling case (auto-cap): show the set% and actual% in parens
                          return (
                            <>
                              {formatPercent(row.contributionFraction)} (
                              {realPct.toFixed(2)}%)
                            </>
                          );
                        }

                        // show integer % when it implies the same dollar amount, else 2 decimal places
                        const intPct = Math.round(realPct);
                        return Math.abs(realPct - intPct) < 0.005
                          ? `${intPct}%`
                          : `${realPct.toFixed(2)}%`;
                      })()}
                    </td>
                    <td>{formatCurrency(row.contributionAmount)}</td>
                    {preferences.showEmployerMatch && (
                      <td>{formatCurrency(row.employerAmount)}</td>
                    )}
                    {preferences.showMegaBackdoor && (
                      <td>{formatPercent(row.afterTaxPercent)}</td>
                    )}
                    {preferences.showMegaBackdoor && (
                      <td>{formatCurrency(row.afterTaxAmount)}</td>
                    )}
                    <td>{formatCurrency(row.cumulativeAmountTotal)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td>{formatCurrency(table.salaryRemaining)}</td>
                  <td></td>
                  <td>
                    {formatCurrency(
                      table.getTable()[retirement.numberOfPayPeriods - 1]
                        .cumulativeIndividualAmount,
                    )}
                  </td>
                  {preferences.showEmployerMatch && (
                    <td>
                      {formatCurrency(
                        table.getTable()[retirement.numberOfPayPeriods - 1]
                          .cumulativeEmployerAmount,
                      )}
                    </td>
                  )}
                  {preferences.showMegaBackdoor && <td></td>}
                  {preferences.showMegaBackdoor && (
                    <td>
                      {formatCurrency(
                        table.getTable()[retirement.numberOfPayPeriods - 1]
                          .cumulativeAfterTaxAmount,
                      )}
                    </td>
                  )}
                  <td>
                    {formatCurrency(
                      table.getTable()[retirement.numberOfPayPeriods - 1]
                        .cumulativeAmountTotal,
                    )}
                  </td>
                </tr>
              </tfoot>
            </Table>
            <div className={shared.actions}>
              <Button onClick={download401kCSV}>Download CSV</Button>
            </div>
          </PhoneCollapse>
        </section>
      </div>

      <Footer />
    </div>
  );
}

export default RetirementSavings;
