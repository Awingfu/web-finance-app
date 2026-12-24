import { describe, it, expect } from "vitest";
import { calcTaxableSocialSecurity } from "../retirement_income_utils";

describe("calcTaxableSocialSecurity", () => {
  it.each([
    ["single", 24000, 25000, 0],
    ["single", 24000, 30000, 2500],
    ["single", 24000, 34000, 4500],
    ["single", 24000, 34100, 4585], // continues from the first tier
    ["single", 24000, 100000, 20400], // capped at 85% of benefits
    ["single", 6000, 36000, 4700], // first tier capped at 50% of benefits
    ["mfj", 40000, 32000, 0],
    ["mfj", 40000, 44000, 6000],
    ["mfj", 40000, 50000, 11100],
  ] as const)("%s: $%i benefits, $%i provisional", (filing, ss, income, tax) =>
    expect(calcTaxableSocialSecurity(ss, income, filing)).toBeCloseTo(tax),
  );
});
