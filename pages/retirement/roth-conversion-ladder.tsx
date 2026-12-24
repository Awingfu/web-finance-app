import { useState, useMemo } from "react";
import {
  Alert,
  Button,
  Form,
  InputGroup,
  Table,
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
import {
  simulateConversionLadder,
  calcBracketFillAmount,
} from "../../src/utils/roth_conversion_ladder_utils";
import type {
  RothConversionInputs,
  FilingStatus,
  ConversionMode,
} from "../../src/utils/roth_conversion_ladder_utils";
import {
  getPresetTable,
  getEffectiveIncrementalRate,
  getMarginalRateFromTable,
  STD_DEDUCTION_SINGLE,
} from "../../src/utils/retirement_tax_tables";
import type {
  RetirementTaxTable,
  TaxBracket,
  PresetId,
} from "../../src/utils/retirement_tax_tables";
import retirementStyles from "../../styles/Retirement.module.scss";
import styles from "../../styles/RothConversionLadder.module.scss";
import shared from "../../styles/shared.module.scss";
import { getRmdStartAge } from "../../src/utils/retirement_income_utils";
import { TAX_YEAR } from "../../src/utils/constants";

// ─── Constants ────────────────────────────────────────────────────────────────

const ROTH_COLOR = CHART.purple;
const SEASONED_COLOR = CHART.green;
const TRAD_COLOR = CHART.orange;
const REF_COLOR = CHART.ink;
const CONVERSION_END_COLOR = CHART.ink;

type TablePreset = PresetId | "custom";

// ─── Custom bracket editor types ──────────────────────────────────────────────

interface BracketRow {
  upTo: string; // "" means unlimited (last bracket only)
  rate: string; // percentage string, e.g. "22" for 22%
}

function tableToEditorRows(table: RetirementTaxTable): BracketRow[] {
  return table.brackets.map((b) => ({
    upTo: b.max === Infinity ? "" : String(b.max),
    rate: String(Math.round(b.rate * 10000) / 100),
  }));
}

function editorRowsToTable(
  rows: BracketRow[],
  stdDeduction: string,
): RetirementTaxTable {
  const sd = Math.max(0, parseFloat(stdDeduction) || 0);
  const brackets: TaxBracket[] = [];
  let prev = 0;
  for (let i = 0; i < rows.length; i++) {
    const isLast = i === rows.length - 1;
    const upToVal = isLast
      ? Infinity
      : Math.max(prev + 1, parseFloat(rows[i].upTo) || prev + 1);
    const rate = Math.min(
      1,
      Math.max(0, (parseFloat(rows[i].rate) || 0) / 100),
    );
    brackets.push({ min: prev, max: isLast ? Infinity : upToVal, rate });
    if (!isLast) prev = upToVal;
  }
  return {
    id: "custom",
    name: "Custom tax table",
    description: "User-defined tax brackets",
    standardDeduction: sd,
    brackets,
  };
}

// ─── Default state ────────────────────────────────────────────────────────────

const LADDER_HORIZON_AGE = 90;

type CoreInputs = Omit<RothConversionInputs, "taxTable" | "lifeExpectancyAge">;

const DEFAULT_INPUTS: CoreInputs = {
  currentAge: 40,
  conversionEndAge: 59,
  traditionalBalance: 500_000,
  rothBalance: 0,
  otherIncome: 30_000,
  conversionMode: "fixed",
  annualConversion: 50_000,
  targetBracketRate: 0.22,
  growthRate: 0.07,
  filingStatus: "single",
};

// ─── Component ────────────────────────────────────────────────────────────────

export default function RothConversionLadder() {
  const { contentStyle: tooltipStyle, labelStyle: tooltipLabelStyle } =
    useChartTooltipProps();
  const [inputs, setInputs] = useState<CoreInputs>(DEFAULT_INPUTS);
  const [showTable, setShowTable] = useState(false);

  // Tax table state
  const [tablePreset, setTablePreset] = useState<TablePreset>("federal");
  const [customRows, setCustomRows] = useState<BracketRow[]>(() =>
    tableToEditorRows(getPresetTable("federal", "single")),
  );
  const [customStdDeduction, setCustomStdDeduction] = useState(
    String(STD_DEDUCTION_SINGLE),
  );

  const setField = <K extends keyof CoreInputs>(key: K, value: CoreInputs[K]) =>
    setInputs((prev) => ({ ...prev, [key]: value }));

  // ── Derived tax table ──────────────────────────────────────────────────────
  const taxTable = useMemo<RetirementTaxTable>(() => {
    if (tablePreset === "custom") {
      return editorRowsToTable(customRows, customStdDeduction);
    }
    return getPresetTable(tablePreset, inputs.filingStatus);
  }, [tablePreset, customRows, customStdDeduction, inputs.filingStatus]);

  // ── Main result ────────────────────────────────────────────────────────────
  const result = useMemo(
    () =>
      simulateConversionLadder({
        ...inputs,
        taxTable,
        lifeExpectancyAge: LADDER_HORIZON_AGE,
      }),
    [inputs, taxTable],
  );

  // ── Available bracket rates ────────────────────────────────────────────────
  const availableBracketRates = useMemo(
    () =>
      Array.from(new Set(taxTable.brackets.map((b) => b.rate))).sort(
        (a, b) => a - b,
      ),
    [taxTable],
  );

  // Ensure targetBracketRate stays valid when table/preset changes
  const safeTargetRate = useMemo(() => {
    if (availableBracketRates.includes(inputs.targetBracketRate)) {
      return inputs.targetBracketRate;
    }
    const lower = availableBracketRates.filter(
      (r) => r <= inputs.targetBracketRate,
    );
    return lower.length > 0
      ? lower[lower.length - 1]
      : (availableBracketRates[0] ?? 0.12);
  }, [availableBracketRates, inputs.targetBracketRate]);

  // ── Live hints ────────────────────────────────────────────────────────────
  const liveFillAmount = useMemo(
    () =>
      inputs.conversionMode === "bracket_fill"
        ? calcBracketFillAmount(inputs.otherIncome, safeTargetRate, taxTable)
        : 0,
    [inputs.conversionMode, inputs.otherIncome, safeTargetRate, taxTable],
  );

  const liveConversionAmount =
    inputs.conversionMode === "fixed"
      ? inputs.annualConversion
      : liveFillAmount;

  const liveConversionRate =
    liveConversionAmount > 0
      ? getEffectiveIncrementalRate(
          inputs.otherIncome,
          liveConversionAmount,
          taxTable,
        )
      : getMarginalRateFromTable(inputs.otherIncome, taxTable);

  const liveBaseRate = getMarginalRateFromTable(inputs.otherIncome, taxTable);

  // ── Tax table editor helpers ───────────────────────────────────────────────
  const handlePresetChange = (newPreset: TablePreset) => {
    if (newPreset === "custom" && tablePreset !== "custom") {
      const seed = getPresetTable(tablePreset as PresetId, inputs.filingStatus);
      setCustomRows(tableToEditorRows(seed));
      setCustomStdDeduction(String(seed.standardDeduction));
    }
    setTablePreset(newPreset);
  };

  const updateBracketRow = (
    idx: number,
    field: keyof BracketRow,
    value: string,
  ) =>
    setCustomRows((prev) =>
      prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)),
    );

  const addBracket = () => {
    if (customRows.length >= 8) return;
    const lastIdx = customRows.length - 1;
    const prevUpTo =
      lastIdx >= 1 ? parseFloat(customRows[lastIdx - 1].upTo) || 50000 : 50000;
    const newUpTo = Math.round((prevUpTo * 1.5) / 1000) * 1000;
    const newRows = [...customRows];
    newRows.splice(lastIdx, 0, {
      upTo: String(newUpTo),
      rate: customRows[lastIdx].rate,
    });
    setCustomRows(newRows);
  };

  const removeBracket = (idx: number) => {
    if (customRows.length <= 1 || idx === customRows.length - 1) return;
    setCustomRows((prev) => prev.filter((_, i) => i !== idx));
  };

  // ── Bracket editor display helpers ────────────────────────────────────────
  const isCustom = tablePreset === "custom";
  const displayRows = isCustom ? customRows : tableToEditorRows(taxTable);
  const displayStdDeduction = isCustom
    ? customStdDeduction
    : String(taxTable.standardDeduction);

  const bracketFromLabels = useMemo(() => {
    const labels: string[] = [];
    let prev = 0;
    for (const row of displayRows) {
      labels.push(formatDollars(prev));
      const parsed = parseFloat(row.upTo);
      prev = isNaN(parsed) || row.upTo === "" ? Infinity : parsed;
    }
    return labels;
  }, [displayRows]);

  // ── Chart data ────────────────────────────────────────────────────────────
  const ladderChartData = useMemo(
    () =>
      result.rungs.map((rung) => ({
        age: rung.conversionAge,
        amount: rung.amount,
        tax: rung.tax,
        effectiveTaxRate: rung.effectiveTaxRate,
        availableAge: rung.availableAge,
      })),
    [result.rungs],
  );

  const balanceChartData = useMemo(
    () =>
      result.rows.map((row) => ({
        age: row.age,
        traditionalBalance: row.traditionalBalance,
        rothBalance: row.rothBalance,
        totalSeasonedToDate: row.totalSeasonedToDate,
      })),
    [result.rows],
  );

  // ── Trad balance at end of conversion window ─────────────────────────────
  const tradBalAtConversionEnd =
    result.rows.find((r) => r.age === inputs.conversionEndAge)
      ?.traditionalBalance ?? 0;

  const rothBalAtConversionEnd =
    result.rows.find((r) => r.age === inputs.conversionEndAge)?.rothBalance ??
    0;

  const ladderFullyConverted =
    result.conversionCompleteAge !== null &&
    result.conversionCompleteAge <= inputs.conversionEndAge;

  // ── Validation warnings ───────────────────────────────────────────────────
  const warnZeroFill =
    inputs.conversionMode === "bracket_fill" && liveFillAmount <= 0;

  // ── CSV download ──────────────────────────────────────────────────────────
  const handleDownloadCSV = () => {
    const header = [
      "Age",
      "Traditional balance",
      "Roth balance",
      "Conversion Amount",
      "Tax Paid",
      "Effective Rate",
      "Newly Seasoned",
      "Total Seasoned",
      "Cumulative Tax",
      "Cumulative Converted",
    ].join(",");
    const csvRows = result.rows.map((r) =>
      [
        r.age,
        r.traditionalBalance.toFixed(0),
        r.rothBalance.toFixed(0),
        r.conversionAmount.toFixed(0),
        r.taxPaid.toFixed(0),
        (r.effectiveTaxRate * 100).toFixed(1) + "%",
        r.newlySeasonedAmount.toFixed(0),
        r.totalSeasonedToDate.toFixed(0),
        r.cumulativeTaxPaid.toFixed(0),
        r.cumulativeConverted.toFixed(0),
      ].join(","),
    );
    const csv = [header, ...csvRows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "roth-conversion-ladder.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  // ─────────────────────────────────────────────────────────────────────────

  return (
    <div className={retirementStyles.container}>
      <Header titleName="Roth Conversion Ladder" />

      <main className={retirementStyles.main}>
        <h1>Roth conversion ladder</h1>
        <p>
          Move money from a Traditional IRA to a Roth a little each year. You
          can fill up low tax brackets, and take converted money out without a
          penalty after five years.
        </p>
      </main>

      <div className={retirementStyles.content}>
        {/* ── FORM ─────────────────────────────────────────────────────────── */}
        <Form className={retirementStyles.form}>
          {/* ── Filing Status ── */}
          <Form.Label>Filing status</Form.Label>
          <InputGroup className="mb-3 w-100">
            <Form.Select
              value={inputs.filingStatus}
              onChange={(e) =>
                setField("filingStatus", e.target.value as FilingStatus)
              }
            >
              <option value="single">Single</option>
              <option value="mfj">Married filing jointly</option>
            </Form.Select>
          </InputGroup>

          {/* ── Ages ── */}
          <h2 className={shared.sectionLabel}>Ages</h2>

          <div className={shared.twoCol}>
            <div className={shared.col}>
              <Form.Label>Current age</Form.Label>
              <Form.Select
                className="mb-3"
                value={inputs.currentAge}
                onChange={(e) => {
                  const age = parseInt(e.target.value);
                  setField("currentAge", age);
                  if (inputs.conversionEndAge <= age) {
                    setField("conversionEndAge", age + 1);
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
              <Form.Label>Last conversion age</Form.Label>
              <TooltipOnHover
                text="The last age at which you want to make Roth conversions. Conversions stop after this age. Often set to 59 to avoid overlap with penalty-free withdrawals."
                nest={
                  <Form.Select
                    className="mb-3"
                    value={inputs.conversionEndAge}
                    onChange={(e) =>
                      setField("conversionEndAge", parseInt(e.target.value))
                    }
                  >
                    {Array.from(
                      { length: 80 - inputs.currentAge },
                      (_, i) => inputs.currentAge + i,
                    ).map((age) => (
                      <option key={age} value={age}>
                        {age}
                      </option>
                    ))}
                  </Form.Select>
                }
              />
            </div>
          </div>

          {/* ── Account Balances ── */}
          <h2 className={shared.sectionLabel}>Account balances</h2>

          <Form.Label>Traditional IRA / 401k balance</Form.Label>
          <TooltipOnHover
            text="Your current pre-tax Traditional IRA or 401k balance. This is the account you will be converting from."
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.traditionalBalance)}
                  onChange={(e) =>
                    setField(
                      "traditionalBalance",
                      clamp(parseFloat(e.target.value), 0, 100_000_000),
                    )
                  }
                />
              </InputGroup>
            }
          />

          <Form.Label>Existing Roth IRA balance</Form.Label>
          <TooltipOnHover
            text="Any existing Roth IRA balance you already have. This grows separately alongside your conversions."
            nest={
              <InputGroup className="mb-3 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.rothBalance)}
                  onChange={(e) =>
                    setField(
                      "rothBalance",
                      clamp(parseFloat(e.target.value), 0, 100_000_000),
                    )
                  }
                />
              </InputGroup>
            }
          />

          {/* ── Other Income ── */}
          <h2 className={shared.sectionLabel}>
            Other income during conversions
          </h2>

          <Form.Label>Annual ordinary income (non-conversion)</Form.Label>
          <TooltipOnHover
            text="Social Security, wages, pension, or other ordinary income during your conversion years. Conversions stack on top of this income for tax purposes."
            nest={
              <InputGroup className="mb-1 w-100">
                <InputGroup.Text>$</InputGroup.Text>
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(inputs.otherIncome)}
                  onChange={(e) =>
                    setField(
                      "otherIncome",
                      clamp(parseFloat(e.target.value), 0, 1_000_000),
                    )
                  }
                />
                <InputGroup.Text>/ yr</InputGroup.Text>
              </InputGroup>
            }
          />
          <p className={shared.rateHint}>
            Marginal rate at this income level:{" "}
            <strong>{formatPercent(liveBaseRate)}</strong>
          </p>

          {/* ── Conversion Strategy ── */}
          <h2 className={shared.sectionLabel}>Conversion strategy</h2>

          <div className={styles.conversionModeToggle}>
            <ToggleButtonGroup
              type="radio"
              name="conversionMode"
              value={inputs.conversionMode}
              onChange={(v: ConversionMode) => setField("conversionMode", v)}
            >
              <ToggleButton
                id="mode-fixed"
                value="fixed"
                variant="outline-secondary"
                size="sm"
              >
                Fixed amount
              </ToggleButton>
              <ToggleButton
                id="mode-fill"
                value="bracket_fill"
                variant="outline-secondary"
                size="sm"
              >
                Fill to bracket
              </ToggleButton>
            </ToggleButtonGroup>
          </div>

          {inputs.conversionMode === "fixed" ? (
            <>
              <Form.Label>Annual conversion amount</Form.Label>
              <TooltipOnHover
                text="The fixed dollar amount to convert from Traditional to Roth each year. Conversions stop when the Traditional balance is depleted or conversionEndAge is reached."
                nest={
                  <InputGroup className="mb-1 w-100">
                    <InputGroup.Text>$</InputGroup.Text>
                    <Form.Control
                      type="number"
                      onWheel={(e) => e.currentTarget.blur()}
                      value={formatStateValue(inputs.annualConversion)}
                      onChange={(e) =>
                        setField(
                          "annualConversion",
                          clamp(parseFloat(e.target.value), 0, 10_000_000),
                        )
                      }
                    />
                    <InputGroup.Text>/ yr</InputGroup.Text>
                  </InputGroup>
                }
              />
            </>
          ) : (
            <>
              <Form.Label>Fill up to bracket</Form.Label>
              <TooltipOnHover
                text="Convert enough each year to fill up to the top of this tax bracket ceiling. Income stacks on top of your other income."
                nest={
                  <InputGroup className="mb-1 w-100">
                    <Form.Select
                      value={safeTargetRate}
                      onChange={(e) => {
                        setField(
                          "targetBracketRate",
                          parseFloat(e.target.value),
                        );
                      }}
                    >
                      {availableBracketRates.map((r) => (
                        <option key={r} value={r}>
                          {formatPercent(r)} bracket
                        </option>
                      ))}
                    </Form.Select>
                  </InputGroup>
                }
              />
              {warnZeroFill && (
                <Alert variant="info" className="mt-2 mb-1 py-2">
                  <small>
                    Your other income already exceeds the ceiling of this
                    bracket. No room to convert — try selecting a higher
                    bracket.
                  </small>
                </Alert>
              )}
              {!warnZeroFill && (
                <p className={shared.rateHint}>
                  Fill amount: <strong>{formatDollars(liveFillAmount)}</strong>
                  /yr
                </p>
              )}
            </>
          )}
          <p className={shared.rateHint}>
            Effective tax rate on conversion:{" "}
            <strong>{formatPercent(liveConversionRate)}</strong>
            {liveConversionAmount > 0 && (
              <>
                {" "}
                ({formatDollars(inputs.otherIncome)} base +{" "}
                {formatDollars(liveConversionAmount)} conversion ={" "}
                {formatDollars(inputs.otherIncome + liveConversionAmount)} total
                ordinary income)
              </>
            )}
          </p>

          {/* ── Growth ── */}
          <h2 className={shared.sectionLabel}>Growth</h2>

          <Form.Label>Annual growth rate</Form.Label>
          <TooltipOnHover
            text="Expected average annual return on investments. Applied to both Traditional and Roth balances after end-of-year conversions."
            nest={
              <InputGroup className="mb-3 w-100">
                <Form.Control
                  type="number"
                  onWheel={(e) => e.currentTarget.blur()}
                  value={formatStateValue(
                    Math.round(inputs.growthRate * 10000) / 100,
                  )}
                  onChange={(e) =>
                    setField(
                      "growthRate",
                      clamp(parseFloat(e.target.value), 0, 30) / 100,
                    )
                  }
                />
                <InputGroup.Text>%</InputGroup.Text>
              </InputGroup>
            }
          />

          {/* ── Tax Table ── */}
          <h2 className={shared.sectionLabel}>Tax table (conversion years)</h2>

          <Form.Label>Tax table preset</Form.Label>
          <InputGroup className="mb-3 w-100">
            <Form.Select
              value={tablePreset}
              onChange={(e) =>
                handlePresetChange(e.target.value as TablePreset)
              }
            >
              <option value="federal">{TAX_YEAR} federal brackets</option>
              <option value="federal_plus10">
                Higher taxes — {TAX_YEAR} brackets + 10% on each rate
              </option>
              <option value="custom">Custom — define your own brackets</option>
            </Form.Select>
          </InputGroup>

          {/* Bracket editor — always visible; locked for presets */}
          <div className={styles.bracketEditor}>
            <div className={shared.twoCol} style={{ alignItems: "flex-end" }}>
              <div className={shared.col}>
                <Form.Label>
                  <small>Standard deduction</small>
                </Form.Label>
                <InputGroup className="mb-3 w-100">
                  <InputGroup.Text>$</InputGroup.Text>
                  <Form.Control
                    type="number"
                    onWheel={(e) => e.currentTarget.blur()}
                    value={displayStdDeduction}
                    disabled={!isCustom}
                    onChange={(e) => setCustomStdDeduction(e.target.value)}
                  />
                </InputGroup>
              </div>
            </div>

            <Table size="sm" className={styles.bracketTable}>
              <thead>
                <tr>
                  <th>From</th>
                  <th>Up to ($)</th>
                  <th>Rate (%)</th>
                  {isCustom && <th></th>}
                </tr>
              </thead>
              <tbody>
                {displayRows.map((row, idx) => {
                  const isLast = idx === displayRows.length - 1;
                  return (
                    <tr key={idx}>
                      <td className={styles.bracketFrom}>
                        {bracketFromLabels[idx]}
                      </td>
                      <td>
                        {isLast ? (
                          <span className={styles.unlimited}>Unlimited</span>
                        ) : (
                          <Form.Control
                            size="sm"
                            type="number"
                            onWheel={(e) => e.currentTarget.blur()}
                            value={row.upTo}
                            disabled={!isCustom}
                            onChange={(e) =>
                              updateBracketRow(idx, "upTo", e.target.value)
                            }
                          />
                        )}
                      </td>
                      <td>
                        <Form.Control
                          size="sm"
                          type="number"
                          onWheel={(e) => e.currentTarget.blur()}
                          value={row.rate}
                          disabled={!isCustom}
                          onChange={(e) =>
                            updateBracketRow(idx, "rate", e.target.value)
                          }
                        />
                      </td>
                      {isCustom && (
                        <td>
                          <button
                            type="button"
                            className={styles.bracketDelete}
                            disabled={isLast || customRows.length <= 1}
                            onClick={() => removeBracket(idx)}
                            aria-label="Remove bracket"
                          >
                            ×
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </Table>

            {isCustom && (
              <Button
                variant="outline-secondary"
                size="sm"
                onClick={addBracket}
                disabled={customRows.length >= 8}
              >
                + Add Bracket
              </Button>
            )}
          </div>
        </Form>

        {/* ── RESULTS ──────────────────────────────────────────────────────── */}
        <div role="region" aria-label="Results" className={shared.results}>
          <ResultHeadline
            label="Your first conversion is penalty-free at age"
            value={result.firstWithdrawalAge}
          >
            {ladderFullyConverted
              ? `Your whole Traditional balance is converted by age ${result.conversionCompleteAge}. After that it all grows tax-free, with no required withdrawals.`
              : `${formatDollars(tradBalAtConversionEnd)} is still in your Traditional account after your last conversion at age ${inputs.conversionEndAge}. It keeps growing, and required withdrawals start at age ${getRmdStartAge(inputs.currentAge)}. To convert more, raise the yearly amount or convert for longer.`}
          </ResultHeadline>

          {/* Summary cards — row 1: conversion activity */}
          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Total converted</div>
              <div className={shared.cardValue}>
                {formatDollars(result.totalConverted)}
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Total tax paid</div>
              <div className={shared.cardValue}>
                {formatDollars(result.totalTaxPaid)}
              </div>
              <div className={shared.cardSub}>
                Avg {formatPercent(result.averageEffectiveTaxRate)} effective
                rate
              </div>
            </div>
          </div>

          {/* Summary cards — row 2: balances at conversion end */}
          <div className={shared.summaryCards}>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                Trad balance at {inputs.conversionEndAge}
              </div>
              <div className={shared.cardValue}>
                {formatDollars(tradBalAtConversionEnd)}
              </div>
              <div className={shared.cardSub}>
                Remaining after last conversion
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>
                Roth balance at {inputs.conversionEndAge}
              </div>
              <div className={shared.cardValue}>
                {formatDollars(rothBalAtConversionEnd)}
              </div>
              <div className={shared.cardSub}>
                Includes conversions + growth
              </div>
            </div>
            <div className={shared.card}>
              <div className={shared.cardLabel}>Seasoned basis</div>
              <div className={shared.cardValue}>
                {formatDollars(result.finalTotalSeasonedBasis)}
              </div>
              <div className={shared.cardSub}>
                Penalty-free withdrawal basis
              </div>
            </div>
          </div>

          {/* Chart 1: Ladder Rungs */}
          {ladderChartData.length > 0 && (
            <>
              <h2 className={shared.chartTitle}>Conversion rungs</h2>
              <div className={shared.chartWrap}>
                <LazyChart height={260}>
                  {({
                    Bar,
                    BarChart,
                    CartesianGrid,
                    ReferenceLine,
                    Tooltip,
                    XAxis,
                    YAxis,
                  }) => (
                    <BarChart
                      data={ladderChartData}
                      margin={{ top: 10, right: 20, left: 10, bottom: 0 }}
                    >
                      <CartesianGrid vertical={false} />
                      <XAxis dataKey="age" />
                      <YAxis tickFormatter={formatChartDollar} width={55} />
                      <Tooltip
                        formatter={(
                          value: number | undefined,
                          name: string | undefined,
                        ) => {
                          const v = value ?? 0;
                          return [formatDollars(v), name ?? ""];
                        }}
                        content={({ active, payload, label }) => {
                          if (!active || !payload || payload.length === 0)
                            return null;
                          const d = payload[0]?.payload;
                          return (
                            <div
                              style={{
                                background: "var(--bs-body-bg)",
                                border: "1px solid var(--bs-border-color)",
                                padding: "10px 14px",
                                borderRadius: 6,
                                fontSize: "0.85rem",
                              }}
                            >
                              <strong>Age {label}</strong>
                              <div>Amount: {formatDollars(d?.amount ?? 0)}</div>
                              <div>Tax paid: {formatDollars(d?.tax ?? 0)}</div>
                              <div>
                                Effective rate:{" "}
                                {formatPercent(d?.effectiveTaxRate ?? 0)}
                              </div>
                              <div>
                                Available from: age {d?.availableAge ?? "—"}
                              </div>
                            </div>
                          );
                        }}
                      />
                      <ReferenceLine
                        x={result.firstWithdrawalAge}
                        stroke={REF_COLOR}
                        strokeDasharray="4 4"
                        label={{
                          value: "First access",
                          position: "insideTopRight",
                          fontSize: 13,
                        }}
                      />
                      <Bar
                        dataKey="amount"
                        fill={ROTH_COLOR}
                        name="Conversion amount"
                      />
                    </BarChart>
                  )}
                </LazyChart>
                <p className={shared.chartNote}>
                  Each bar is one year&apos;s conversion. The dashed line is
                  when you can first take converted money out without a penalty.
                </p>
              </div>
            </>
          )}

          {ladderChartData.length === 0 && (
            <Alert variant="info">
              No conversions were made. Check that your Traditional balance is
              greater than zero and your conversion end age is at or after your
              current age.
            </Alert>
          )}

          {/* Chart 2: Balance Trajectory */}
          <h2 className={shared.chartTitle}>Balance trajectory</h2>
          <div className={shared.chartWrap}>
            <LazyChart height={280}>
              {({
                Area,
                AreaChart,
                CartesianGrid,
                Legend,
                ReferenceLine,
                Tooltip,
                XAxis,
                YAxis,
              }) => (
                <AreaChart
                  data={balanceChartData}
                  margin={{ top: 10, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="age" />
                  <YAxis tickFormatter={formatChartDollar} width={55} />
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
                  <ReferenceLine
                    x={result.firstWithdrawalAge}
                    stroke={REF_COLOR}
                    strokeDasharray="4 4"
                    label={{
                      value: "Access",
                      position: "insideTopLeft",
                      fontSize: 13,
                    }}
                  />
                  <ReferenceLine
                    x={inputs.conversionEndAge}
                    stroke={CONVERSION_END_COLOR}
                    strokeDasharray="4 4"
                    label={{
                      value: "Conversions end",
                      position: "insideTopLeft",
                      dy: 18,
                      fontSize: 13,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="rothBalance"
                    stroke={ROTH_COLOR}
                    fill={ROTH_COLOR}
                    fillOpacity={0.15}
                    name="Roth balance"
                  />
                  <Area
                    type="monotone"
                    dataKey="totalSeasonedToDate"
                    stroke={SEASONED_COLOR}
                    fill={SEASONED_COLOR}
                    fillOpacity={0.2}
                    name="Seasoned basis"
                  />
                  <Area
                    type="monotone"
                    dataKey="traditionalBalance"
                    stroke={TRAD_COLOR}
                    fill={TRAD_COLOR}
                    fillOpacity={0.15}
                    name="Traditional balance"
                  />
                </AreaChart>
              )}
            </LazyChart>
            <p className={shared.chartNote}>
              The seasoned basis is converted money you can take out without a
              penalty. Required withdrawals (RMDs) aren&apos;t included.
            </p>
          </div>

          <p className={shared.chartNote}>
            This assumes you pay the tax on each conversion with other cash,
            which leaves more in your Roth. If the tax comes out of the
            converted money, your Roth balance will be lower.
          </p>

          {/* Detail table toggle */}
          <div className={shared.actions}>
            <Button onClick={handleDownloadCSV}>Download CSV</Button>
            <Button
              variant="outline-primary"
              aria-expanded={showTable}
              onClick={() => setShowTable((v) => !v)}
            >
              {showTable ? "Hide" : "Show"} yearly table
            </Button>
          </div>

          {showTable && (
            <div style={{ overflowX: "auto" }}>
              <Table size="sm" hover>
                <thead>
                  <tr>
                    <th>Age</th>
                    <th>Trad bal</th>
                    <th>Roth bal</th>
                    <th>Conversion</th>
                    <th>Tax paid</th>
                    <th>Rate</th>
                    <th>Newly seasoned</th>
                    <th>Total seasoned</th>
                    <th>Cum. tax</th>
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row) => (
                    <tr key={row.age}>
                      <td>{row.age}</td>
                      <td>{formatDollars(row.traditionalBalance)}</td>
                      <td>{formatDollars(row.rothBalance)}</td>
                      <td>
                        {row.conversionAmount > 0
                          ? formatDollars(row.conversionAmount)
                          : "—"}
                      </td>
                      <td>
                        {row.taxPaid > 0 ? formatDollars(row.taxPaid) : "—"}
                      </td>
                      <td>
                        {row.effectiveTaxRate > 0
                          ? formatPercent(row.effectiveTaxRate)
                          : "—"}
                      </td>
                      <td>
                        {row.newlySeasonedAmount > 0
                          ? formatDollars(row.newlySeasonedAmount)
                          : "—"}
                      </td>
                      <td>{formatDollars(row.totalSeasonedToDate)}</td>
                      <td>{formatDollars(row.cumulativeTaxPaid)}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}
