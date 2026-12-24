/** This files contains the US States and their withholding data (if filled out)
 *   3 classes for each state: flat tax, brackets (with optional married brackets), and unknown.
 *   State taxes are hard. Some states let you choose your own withholding like AZ.
 *   TODO, add more custom state logic and major city tax toggles
 */
import { TAX_CLASSES } from "./constants";

// Interfaces and exporting type checkers
interface DeductionPhaseOut {
  start: number; // income where the deduction starts shrinking
  range: number; // income past start at which it reaches 0
}

interface US_STATE_BASIC {
  name: string;
  abbreviation: string;
  deductionPhaseOut?: DeductionPhaseOut;
  marriedDeductionPhaseOut?: DeductionPhaseOut;
}

interface US_STATE_TAX_UNKNOWN extends US_STATE_BASIC {
  brackets?: never; // implied Single
  marriedBrackets?: never;
  flatTax?: never;
  standardDeduction?: never;
  marriedStandardDeduction?: never;
}

export function instanceOfTaxUnknown(
  object: any,
): object is US_STATE_TAX_UNKNOWN {
  return !(object.brackets || object.flatTax != undefined); //explicit undefined check since 0 is falsy
}

interface US_STATE_TAX_BRACKETS extends US_STATE_BASIC {
  flatTax?: never;
  standardDeduction?: number;
  marriedStandardDeduction?: number;
  brackets: number[][]; // format of bracket [min, max, tax bracket]
  marriedBrackets?: number[][];
}

export function instanceOfFlatTax(object: any): object is US_STATE_TAX_FLAT {
  return !object.brackets && object.flatTax != undefined;
}

interface US_STATE_TAX_FLAT extends US_STATE_BASIC {
  flatTax: number; // should be a decimal fraction
  standardDeduction?: number;
  marriedStandardDeduction?: number;
  brackets?: never;
  marriedBrackets?: never;
}

export function instanceOfTaxBrackets(
  object: any,
): object is US_STATE_TAX_BRACKETS {
  return !object.flatTax && object.brackets;
}

type US_STATE_TAX_MAP =
  | US_STATE_TAX_UNKNOWN
  | US_STATE_TAX_BRACKETS
  | US_STATE_TAX_FLAT;

interface US_STATE_MAP {
  [key: string]: US_STATE_TAX_MAP;
}

// Income left after the state's standard deduction, never below 0
const getIncomeAfterDeduction = (
  state: US_STATE_TAX_MAP,
  annualIncome: number,
  taxClass: TAX_CLASSES,
): number => {
  const isMarried = taxClass === TAX_CLASSES.MARRIED_FILING_JOINTLY;
  let deduction =
    (isMarried && state.marriedStandardDeduction) ||
    state.standardDeduction ||
    0;
  const phaseOut = isMarried
    ? state.marriedDeductionPhaseOut
    : state.deductionPhaseOut;
  if (phaseOut) {
    const fraction = (annualIncome - phaseOut.start) / phaseOut.range;
    deduction *= 1 - Math.min(1, Math.max(0, fraction));
  }
  return Math.max(0, annualIncome - deduction);
};

// main function to export
export const determineStateTaxesWithheld = (
  stateAbbreviation: string,
  taxableAnnualIncome: number,
  taxClass: TAX_CLASSES,
): number => {
  let us_state_object = US_STATES_MAP[stateAbbreviation];
  const income = getIncomeAfterDeduction(
    us_state_object,
    taxableAnnualIncome,
    taxClass,
  );

  if (instanceOfTaxUnknown(us_state_object)) {
    // console.log(
    //   us_state_object.name + " State's taxes are not defined, returning 0."
    // );
    return 0;
  }
  if (instanceOfFlatTax(us_state_object)) {
    // console.log(
    //   us_state_object.name +
    //     " State has a flat tax of " +
    //     us_state_object.flatTax +
    //     "%"
    // );
    return us_state_object.flatTax * income;
  }
  if (instanceOfTaxBrackets(us_state_object)) {
    let withholdingBrackets = us_state_object.brackets;
    if (
      taxClass === TAX_CLASSES.MARRIED_FILING_JOINTLY &&
      us_state_object.marriedBrackets
    ) {
      withholdingBrackets = us_state_object.marriedBrackets;
    }
    for (let row = 0; row < withholdingBrackets.length; row++) {
      // if we're at the last bracket or the max at the current bracket is higher than income
      if (
        withholdingBrackets[row][1] === Infinity ||
        withholdingBrackets[row][1] > income
      ) {
        // cumulative from previous rows + (income - min income at bracket) * tax rate at bracket
        // console.log(
        //   "You're at the " +
        //     withholdingBrackets[row][3] * 100 +
        //     "% tax bracket for " +
        //     us_state_object.name +
        //     " State"
        // );
        return (
          withholdingBrackets[row][2] +
          (income - withholdingBrackets[row][0]) * withholdingBrackets[row][3]
        );
      }
    }
  }
  console.log("State tax withholding error. Unreachable code reached.");
  return 0;
};

export const getStateMarginalRate = (
  stateAbbreviation: string,
  taxableAnnualIncome: number,
  taxClass: TAX_CLASSES,
): number => {
  const us_state_object = US_STATES_MAP[stateAbbreviation];
  const income = getIncomeAfterDeduction(
    us_state_object,
    taxableAnnualIncome,
    taxClass,
  );

  if (instanceOfTaxUnknown(us_state_object)) return 0;
  if (instanceOfFlatTax(us_state_object)) return us_state_object.flatTax;
  if (instanceOfTaxBrackets(us_state_object)) {
    let withholdingBrackets = us_state_object.brackets;
    if (
      taxClass === TAX_CLASSES.MARRIED_FILING_JOINTLY &&
      us_state_object.marriedBrackets
    ) {
      withholdingBrackets = us_state_object.marriedBrackets;
    }
    for (let row = 0; row < withholdingBrackets.length; row++) {
      if (
        withholdingBrackets[row][1] === Infinity ||
        withholdingBrackets[row][1] > income
      ) {
        return withholdingBrackets[row][3];
      }
    }
  }
  return 0;
};

// Other sources for flat tax: https://www.nerdwallet.com/article/taxes/state-income-tax-rates
// this table is to prioritize withholdings rather than taxes, although most are tax rates
// format inspiration: https://gist.github.com/mshafrir/2646763
// Numbers are for 2027 where the state has published them. A state still on 2026 numbers says so in its entry,
// and entries sourced to the 2026 Tax Foundation table have no known 2027 change.
export const US_STATES_MAP: US_STATE_MAP = {
  None: { name: "None", abbreviation: "None", flatTax: 0 }, //adding None
  AL: {
    name: "Alabama",
    abbreviation: "AL",
    // source: https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/
    // ignoring occupational tax rates, etc.
    standardDeduction: 3000,
    marriedStandardDeduction: 8500,
    brackets: [
      [0, 500, 0, 0.02],
      [500, 3000, 10, 0.04],
      [3000, Infinity, 110, 0.05],
    ],
    marriedBrackets: [
      [0, 1000, 0, 0.02],
      [1000, 6000, 20, 0.04],
      [6000, Infinity, 220, 0.05],
    ],
  },
  AK: { name: "Alaska", abbreviation: "AK", flatTax: 0 },
  AS: { name: "American Samoa", abbreviation: "AS" },
  AZ: {
    name: "Arizona",
    abbreviation: "AZ",
    // Arizona has not published its 2027 deduction; assumes it follows the federal amount:
    // https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
    flatTax: 0.025,
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
  },
  AR: {
    name: "Arkansas",
    abbreviation: "AR",
    // Act 1 of 2026 (1st Extraordinary Session): https://arkleg.state.ar.us/Home/FTPDocument?path=%2FACTS%2F2026S1%2FPublic%2FACT1.pdf
    // 2027 indexed amounts not published yet; these are 2026.
    // The law has one table up to $94,700 and a higher one above it, joined by an adjustment that
    // adds $10 of tax per $100 of income. The 13.7% row is that adjustment (3.7% + 10%).
    standardDeduction: 2470,
    marriedStandardDeduction: 4940,
    brackets: [
      [0, 5600, 0, 0],
      [5600, 11200, 0, 0.02],
      [11200, 16000, 112, 0.03],
      [16000, 26400, 256, 0.034],
      [26400, 94700, 609.6, 0.037],
      [94700, 97573, 3136.7, 0.137],
      [97573, Infinity, 3530.3, 0.037],
    ],
  },
  CA: {
    name: "California",
    abbreviation: "CA",
    // 2026 schedule, the latest published and the one behind the 2027 withholding tables:
    // https://www.ftb.ca.gov/forms/2026/2026-540-tax-rate-schedules.pdf
    // https://edd.ca.gov/siteassets/files/pdf_pub_ctr/27methb.pdf
    // top rate includes the 1% surcharge above $1,000,000
    // we're ignoring itemized deductions, credits, allowances, and exemptions...
    standardDeduction: 5900,
    marriedStandardDeduction: 11800,
    brackets: [
      [0, 11456, 0, 0.01],
      [11456, 27157, 114.56, 0.02],
      [27157, 42861, 428.58, 0.04],
      [42861, 59498, 1056.74, 0.06],
      [59498, 75197, 2054.96, 0.08],
      [75197, 384109, 3310.88, 0.093],
      [384109, 460927, 32039.7, 0.103],
      [460927, 768213, 39951.95, 0.113],
      [768213, 1000000, 74675.27, 0.123],
      [1000000, Infinity, 103185.07, 0.133],
    ],
    marriedBrackets: [
      [0, 22912, 0, 0.01],
      [22912, 54314, 229.12, 0.02],
      [54314, 85722, 857.16, 0.04],
      [85722, 118996, 2113.48, 0.06],
      [118996, 150394, 4109.92, 0.08],
      [150394, 768218, 6621.76, 0.093],
      [768218, 921854, 64079.39, 0.103],
      [921854, 1000000, 79903.9, 0.113],
      [1000000, 1536426, 88734.4, 0.123],
      [1536426, Infinity, 154714.8, 0.133],
    ],
  },
  CO: {
    name: "Colorado",
    abbreviation: "CO",
    // Amendment 87 replaced the flat tax with graduated rates from Jan 1 2027. Same brackets for all filers.
    // source: https://tax.colorado.gov/sites/default/files/2026-11/DR_1098_2027.pdf
    // uses the federal deduction (tax owed); the withholding worksheet only allows $5,500 / $11,000
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
    brackets: [
      [0, 25000, 0, 0.037],
      [25000, 100000, 925, 0.042],
      [100000, 500000, 4075, 0.044],
      [500000, 750000, 21675, 0.074],
      [750000, 1000000, 40175, 0.079],
      [1000000, Infinity, 59925, 0.084],
    ],
  },
  CT: {
    name: "Connecticut",
    abbreviation: "CT",
    // source: https://portal.ct.gov/-/media/drs/forms/2027/es-forms/ct1040es-flat0127.pdf
    standardDeduction: 15000,
    marriedStandardDeduction: 24000,
    brackets: [
      [0, 10000, 0, 0.02],
      [10000, 50000, 200, 0.045],
      [50000, 100000, 2000, 0.055],
      [100000, 200000, 4750, 0.06],
      [200000, 250000, 10750, 0.065],
      [250000, 500000, 14000, 0.069],
      [500000, Infinity, 31250, 0.0699],
    ],
    marriedBrackets: [
      [0, 20000, 0, 0.02],
      [20000, 100000, 400, 0.045],
      [100000, 200000, 4000, 0.055],
      [200000, 400000, 9500, 0.06],
      [400000, 500000, 21500, 0.065],
      [500000, 1000000, 28000, 0.069],
      [1000000, Infinity, 62500, 0.0699],
    ],
  },
  DE: {
    name: "Delaware",
    abbreviation: "DE",
    standardDeduction: 3250,
    marriedStandardDeduction: 6500,
    // 2020 data excluding exemptions: https://nfc.usda.gov/Publications/HR_Payroll/Taxes/Bulletins/2020/TAXES-20-29.htm
    // ignoring exemptions
    brackets: [
      [0, 2000, 0, 0],
      [2000, 5000, 0, 0.022],
      [5000, 10000, 66, 0.039],
      [10000, 20000, 261, 0.048],
      [20000, 25000, 741, 0.052],
      [25000, 60000, 1001, 0.0555],
      [60000, Infinity, 2943.5, 0.066],
    ],
  },
  DC: {
    name: "District Of Columbia",
    abbreviation: "DC",
    // 2027 deduction not published yet; this is the 2026 amount:
    // https://otr.cfo.dc.gov/release/notice-oct-1-2026-tax-changes
    standardDeduction: 15000,
    marriedStandardDeduction: 30000,
    brackets: [
      [0, 10000, 0, 0.04],
      [10000, 40000, 400, 0.06],
      [40000, 60000, 2200, 0.065],
      [60000, 250000, 3500, 0.085],
      [250000, 500000, 19650, 0.0925],
      [500000, 1000000, 42775, 0.0975],
      [1000000, Infinity, 91525, 0.1075],
    ],
  },
  FM: { name: "Federated States Of Micronesia", abbreviation: "FM" },
  FL: { name: "Florida", abbreviation: "FL", flatTax: 0 },
  GA: {
    name: "Georgia",
    abbreviation: "GA",
    // 2027 amounts not published yet; these are 2026. HB 463, retroactive to Jan 1 2026: https://www.legis.ga.gov/api/legislation/document/20252026/249080
    flatTax: 0.0499,
    standardDeduction: 15000,
    marriedStandardDeduction: 30000,
  },
  GU: { name: "Guam", abbreviation: "GU" },
  HI: {
    name: "Hawaii",
    abbreviation: "HI",
    // Act 24 (2026) brackets for 2027: https://files.hawaii.gov/tax/news/announce/ann26-06.pdf
    // deduction: https://files.hawaii.gov/tax/news/announce/ann24-03.pdf
    standardDeduction: 8000,
    marriedStandardDeduction: 16000,
    brackets: [
      [0, 14400, 0, 0.014],
      [14400, 19200, 201.6, 0.025],
      [19200, 24000, 321.6, 0.05],
      [24000, 36000, 561.6, 0.064],
      [36000, 48000, 1329.6, 0.068],
      [48000, 125000, 2145.6, 0.072],
      [125000, 175000, 7689.6, 0.076],
      [175000, 225000, 11489.6, 0.0825],
      [225000, 275000, 15614.6, 0.09],
      [275000, 325000, 20114.6, 0.1],
      [325000, 500000, 25114.6, 0.11],
      [500000, Infinity, 44364.6, 0.13],
    ],
    marriedBrackets: [
      [0, 28800, 0, 0.014],
      [28800, 38400, 403.2, 0.025],
      [38400, 48000, 643.2, 0.05],
      [48000, 72000, 1123.2, 0.064],
      [72000, 96000, 2659.2, 0.068],
      [96000, 250000, 4291.2, 0.072],
      [250000, 350000, 15379.2, 0.076],
      [350000, 450000, 22979.2, 0.0825],
      [450000, 550000, 31229.2, 0.09],
      [550000, 650000, 40229.2, 0.1],
      [650000, 1000000, 50229.2, 0.11],
      [1000000, Infinity, 88729.2, 0.13],
    ],
  },
  ID: {
    name: "Idaho",
    abbreviation: "ID",
    // uses the 2027 federal standard deduction: https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
    // 2027 zero bracket not published yet; $4,811 is the latest figure
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
    brackets: [
      [0, 4811, 0, 0.0],
      [4811, Infinity, 0, 0.053],
    ],
    marriedBrackets: [
      [0, 9622, 0, 0.0],
      [9622, Infinity, 0, 0.053],
    ],
  },
  IL: { name: "Illinois", abbreviation: "IL", flatTax: 0.0495 },
  IN: { name: "Indiana", abbreviation: "IN", flatTax: 0.029 }, // 2027: https://www.in.gov/dor/files/dn01.pdf
  IA: {
    name: "Iowa",
    abbreviation: "IA",
    // uses the 2027 federal standard deduction: https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
    flatTax: 0.038,
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
  },
  KS: {
    name: "Kansas",
    abbreviation: "KS",
    // source: https://www.ksrevenue.gov/pdf/k-40es27.pdf
    standardDeduction: 3605,
    marriedStandardDeduction: 8240,
    brackets: [
      [0, 23000, 0, 0.052],
      [23000, Infinity, 1196, 0.0558],
    ],
    marriedBrackets: [
      [0, 46000, 0, 0.052],
      [46000, Infinity, 2392, 0.0558],
    ],
  },
  KY: {
    name: "Kentucky",
    abbreviation: "KY",
    flatTax: 0.035,
    standardDeduction: 3470,
  }, // updated 2027
  LA: {
    name: "Louisiana",
    abbreviation: "LA",
    // 2027 deduction not published yet; this is the 2026 amount: https://dam.ldr.la.gov/taxforms/1306-1-26.pdf
    flatTax: 0.03,
    standardDeduction: 12875,
    marriedStandardDeduction: 25750,
  },
  ME: {
    name: "Maine",
    abbreviation: "ME",
    // 2027 schedule, top row includes the 2% surcharge: https://clearmoneyguide.com/maine-tax-brackets-2027/
    // (secondary source quoting Maine Revenue Services, Nov 5 2026)
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
    brackets: [
      [0, 28250, 0, 0.058],
      [28250, 66850, 1638.5, 0.0675],
      [66850, 1030400, 4244, 0.0715],
      [1030400, Infinity, 73137.83, 0.0915],
    ],
    marriedBrackets: [
      [0, 56500, 0, 0.058],
      [56500, 133750, 3277, 0.0675],
      [133750, 1545600, 8491.38, 0.0715],
      [1545600, Infinity, 109438.65, 0.0915],
    ],
  },
  MH: { name: "Marshall Islands", abbreviation: "MH" },
  MD: {
    name: "Maryland",
    abbreviation: "MD",
    // 2027 deduction: https://www.marylandcomptroller.gov/content/dam/mdcomp/tax/forms/2027/mw507.pdf
    standardDeduction: 3500,
    marriedStandardDeduction: 7000,
    brackets: [
      [0, 1000, 0, 0.02],
      [1000, 2000, 20, 0.03],
      [2000, 3000, 50, 0.04],
      [3000, 100000, 90, 0.0475],
      [100000, 125000, 4697.5, 0.05],
      [125000, 150000, 5947.5, 0.0525],
      [150000, 250000, 7260, 0.055],
      [250000, 500000, 12760, 0.0575],
      [500000, 1000000, 27135, 0.0625],
      [1000000, Infinity, 58385, 0.065],
    ],
    marriedBrackets: [
      [0, 1000, 0, 0.02],
      [1000, 2000, 20, 0.03],
      [2000, 3000, 50, 0.04],
      [3000, 150000, 90, 0.0475],
      [150000, 175000, 7072.5, 0.05],
      [175000, 225000, 8322.5, 0.0525],
      [225000, 300000, 10947.5, 0.055],
      [300000, 600000, 15072.5, 0.0575],
      [600000, 1200000, 32322.5, 0.0625],
      [1200000, Infinity, 69822.5, 0.065],
    ],
  },
  MA: {
    name: "Massachusetts",
    abbreviation: "MA",
    // 2027 surtax threshold (draft Circular M, Dec 11 2026):
    // https://www.mass.gov/doc/draft-massachusetts-circular-m-income-tax-withholding-tables-at-50-effective-january-1-2027/download
    // ignoring personal exemptions; top row includes the 4% millionaires surtax
    brackets: [
      [0, 1143700, 0, 0.05],
      [1143700, Infinity, 57185, 0.09],
    ],
  },
  MI: {
    name: "Michigan",
    abbreviation: "MI",
    flatTax: 0.0425,
  },
  MN: {
    name: "Minnesota",
    abbreviation: "MN",
    // source: https://www.revenue.state.mn.us/sites/default/files/2026-12/inflation-adjusted-amounts-2027.pdf
    standardDeduction: 15800,
    marriedStandardDeduction: 31600,
    brackets: [
      [0, 34390, 0, 0.0535],
      [34390, 112980, 1839.87, 0.068],
      [112980, 209740, 7183.99, 0.0785],
      [209740, Infinity, 14779.65, 0.0985],
    ],
    marriedBrackets: [
      [0, 50280, 0, 0.0535],
      [50280, 199750, 2689.98, 0.068],
      [199750, 348890, 12853.94, 0.0785],
      [348890, Infinity, 24561.43, 0.0985],
    ],
  },
  MS: {
    name: "Mississippi",
    abbreviation: "MS",
    // 3.75% for 2027 under HB 1 (2025): https://billstatus.ls.state.ms.us/documents/2025/pdf/HB/0001-0099/HB0001SG.pdf
    standardDeduction: 2300,
    marriedStandardDeduction: 4600,
    brackets: [
      [0, 10000, 0, 0.0],
      [10000, Infinity, 0, 0.0375],
    ],
  },
  MO: {
    name: "Missouri",
    abbreviation: "MO",
    // source: https://dor.mo.gov/forms/Withholding%20Formula_2027.pdf
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
    brackets: [
      [0, 1392, 0, 0.0],
      [1392, 2784, 0, 0.02],
      [2784, 4176, 27.84, 0.025],
      [4176, 5568, 62.64, 0.03],
      [5568, 6960, 104.4, 0.035],
      [6960, 8352, 153.12, 0.04],
      [8352, 9744, 208.8, 0.045],
      [9744, Infinity, 271.44, 0.047],
    ],
  },
  MT: {
    name: "Montana",
    abbreviation: "MT",
    // source: https://revenuefiles.mt.gov/files/Forms/Publication-1/Publication-1-2027.pdf
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
    brackets: [
      [0, 65000, 0, 0.047],
      [65000, Infinity, 3055, 0.054],
    ],
    marriedBrackets: [
      [0, 130000, 0, 0.047],
      [130000, Infinity, 6110, 0.054],
    ],
  },
  NE: {
    name: "Nebraska",
    abbreviation: "NE",
    // source: https://revenue.nebraska.gov/sites/default/files/doc/tax-forms/2026/f_1040n-es.pdf (2027 form)
    standardDeduction: 9100,
    marriedStandardDeduction: 18200,
    brackets: [
      [0, 4270, 0, 0.0246],
      [4270, 25570, 105.04, 0.0351],
      [25570, Infinity, 852.67, 0.0399],
    ],
    marriedBrackets: [
      [0, 8520, 0, 0.0246],
      [8520, 51150, 209.59, 0.0351],
      [51150, Infinity, 1705.91, 0.0399],
    ],
  },
  NV: { name: "Nevada", abbreviation: "NV", flatTax: 0 },
  NH: { name: "New Hampshire", abbreviation: "NH", flatTax: 0 }, // I&D tax fully repealed Jan 1 2025
  NJ: {
    name: "New Jersey",
    abbreviation: "NJ",
    // source: https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/
    // ignoring deductions and exemptions
    brackets: [
      [0, 20000, 0, 0.014],
      [20000, 35000, 280, 0.0175],
      [35000, 40000, 542.5, 0.035],
      [40000, 75000, 717.5, 0.0553],
      [75000, 500000, 2653, 0.0637],
      [500000, 1000000, 29725.5, 0.0897],
      [1000000, Infinity, 74575.5, 0.1075],
    ],
    marriedBrackets: [
      [0, 20000, 0, 0.014],
      [20000, 50000, 280, 0.0175],
      [50000, 70000, 805, 0.0245],
      [70000, 80000, 1295, 0.035],
      [80000, 150000, 1645, 0.0553],
      [150000, 500000, 5516, 0.0637],
      [500000, 1000000, 27811, 0.0897],
      [1000000, Infinity, 72661, 0.1075],
    ],
  },
  NM: {
    name: "New Mexico",
    abbreviation: "NM",
    // same brackets as 2026: https://www.nmlegis.gov/Sessions/24%20Regular/bills/house/HB0252TRS.pdf
    // uses the 2027 federal standard deduction: https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
    brackets: [
      [0, 5500, 0, 0.015],
      [5500, 16500, 82.5, 0.032],
      [16500, 33500, 434.5, 0.043],
      [33500, 66500, 1165.5, 0.047],
      [66500, 210000, 2716.5, 0.049],
      [210000, Infinity, 9748, 0.059],
    ],
    marriedBrackets: [
      [0, 8000, 0, 0.015],
      [8000, 25000, 120, 0.032],
      [25000, 50000, 664, 0.043],
      [50000, 100000, 1739, 0.047],
      [100000, 315000, 4089, 0.049],
      [315000, Infinity, 14624, 0.059],
    ],
  },
  NY: {
    name: "New York",
    abbreviation: "NY",
    // 2027 cut the five lowest rates by 0.1 points: https://www.nysenate.gov/legislation/laws/TAX/601
    // https://www.tax.ny.gov/forms/publications/wt/nys50-t-nys.htm
    // ignoring deductions and minimum income for tax
    standardDeduction: 8000,
    marriedStandardDeduction: 16050,
    brackets: [
      [0, 8500, 0, 0.038],
      [8500, 11700, 323, 0.043],
      [11700, 13900, 460.6, 0.0505],
      [13900, 80650, 571.7, 0.053],
      [80650, 215400, 4109.45, 0.058],
      [215400, 1077550, 11924.95, 0.0685],
      [1077550, 5000000, 70982.23, 0.0965],
      [5000000, 25000000, 449498.65, 0.103],
      [25000000, Infinity, 2509498.65, 0.109],
    ],
    marriedBrackets: [
      [0, 17150, 0, 0.038],
      [17150, 23600, 651.7, 0.043],
      [23600, 27900, 929.05, 0.0505],
      [27900, 161550, 1146.2, 0.053],
      [161550, 323200, 8229.65, 0.058],
      [323200, 2155350, 17605.35, 0.0685],
      [2155350, 5000000, 143107.63, 0.0965],
      [5000000, 25000000, 417616.35, 0.103],
      [25000000, Infinity, 2477616.35, 0.109],
    ],
  },
  NC: {
    name: "North Carolina",
    abbreviation: "NC",
    // 2027 withholding rate (statutory 3.49% + 0.1%). The withholding formula uses
    // the same deduction for single and married employees.
    // source: https://www.ncdor.gov/income-tax-withholding-tables-and-instructions-employers/open
    flatTax: 0.0359,
    standardDeduction: 12750,
  },
  ND: {
    name: "North Dakota",
    abbreviation: "ND",
    // 2027 brackets not published yet; these are the official 2026 ones:
    // https://www.tax.nd.gov/sites/www/files/documents/forms/individual/2025-iit/28709-form-nd-1es-2026.pdf
    // uses the 2027 federal standard deduction: https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
    standardDeduction: 16600,
    marriedStandardDeduction: 33200,
    brackets: [
      [0, 49575, 0, 0.0],
      [49575, 250400, 0, 0.0195],
      [250400, Infinity, 3916.09, 0.025],
    ],
    marriedBrackets: [
      [0, 82800, 0, 0.0],
      [82800, 304850, 0, 0.0195],
      [304850, Infinity, 4329.98, 0.025],
    ],
  },
  MP: { name: "Northern Mariana Islands", abbreviation: "MP" },
  OH: {
    name: "Ohio",
    abbreviation: "OH",
    // source: https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/
    // no standard deduction
    brackets: [
      [0, 26050, 0, 0.0],
      [26050, Infinity, 0, 0.0275],
    ],
  },
  OK: {
    name: "Oklahoma",
    abbreviation: "OK",
    // source: https://oklahoma.gov/content/dam/ok/en/tax/documents/resources/publications/businesses/withholding-tables/WHTables-2027.pdf
    standardDeduction: 6350,
    marriedStandardDeduction: 12700,
    brackets: [
      [0, 3750, 0, 0.0],
      [3750, 4900, 0, 0.025],
      [4900, 7200, 28.75, 0.035],
      [7200, Infinity, 109.25, 0.045],
    ],
    marriedBrackets: [
      [0, 7500, 0, 0],
      [7500, 9800, 0, 0.025],
      [9800, 14400, 57.5, 0.035],
      [14400, Infinity, 218.5, 0.045],
    ],
  },
  OR: {
    name: "Oregon",
    abbreviation: "OR",
    // source: https://www.oregon.gov/dor/forms/FormsPubs/withholding-tax-formulas_206-436_2027.pdf
    standardDeduction: 3000,
    marriedStandardDeduction: 6000,
    brackets: [
      [0, 4700, 0, 0.0475],
      [4700, 11750, 223.25, 0.0675],
      [11750, 125000, 699.13, 0.0875],
      [125000, Infinity, 10608.5, 0.099],
    ],
    marriedBrackets: [
      [0, 9400, 0, 0.0475],
      [9400, 23500, 446.5, 0.0675],
      [23500, 250000, 1398.25, 0.0875],
      [250000, Infinity, 21217, 0.099],
    ],
  },
  PW: { name: "Palau", abbreviation: "PW" },
  PA: { name: "Pennsylvania", abbreviation: "PA", flatTax: 0.0307 },
  PR: { name: "Puerto Rico", abbreviation: "PR" },
  RI: {
    name: "Rhode Island",
    abbreviation: "RI",
    // top row includes the new 1% surtax: https://tax.ri.gov/sites/g/files/xkgbur541/files/2026-11/ADV_2026_24_Inflation_Adjustments.pdf
    standardDeduction: 11550,
    marriedStandardDeduction: 23150,
    brackets: [
      [0, 84700, 0, 0.0375],
      [84700, 192550, 3176.25, 0.0475],
      [192550, 1000000, 8299.13, 0.0599],
      [1000000, Infinity, 56665.38, 0.0699],
    ],
  },
  SC: {
    name: "South Carolina",
    abbreviation: "SC",
    // H.4216 (Act 110), effective tax year 2026: https://www.scstatehouse.gov/sess126_2025-2026/bills/4216.htm
    standardDeduction: 15000,
    marriedStandardDeduction: 30000,
    deductionPhaseOut: { start: 40000, range: 55000 },
    marriedDeductionPhaseOut: { start: 80000, range: 110000 },
    brackets: [
      [0, 30000, 0, 0.0199],
      [30000, Infinity, 597, 0.0521],
    ],
  },
  SD: { name: "South Dakota", abbreviation: "SD", flatTax: 0 },
  TN: { name: "Tennessee", abbreviation: "TN", flatTax: 0 },
  TX: { name: "Texas", abbreviation: "TX", flatTax: 0 },
  UT: { name: "Utah", abbreviation: "UT", flatTax: 0.0445 }, // SB 60, retroactive to Jan 1 2026
  VT: {
    name: "Vermont",
    abbreviation: "VT",
    // 2027 amounts not published yet; these are 2026: https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/
    standardDeduction: 7650,
    marriedStandardDeduction: 15300,
    brackets: [
      [0, 49400, 0, 0.0335],
      [49400, 119700, 1654.9, 0.066],
      [119700, 249700, 6294.7, 0.076],
      [249700, Infinity, 16174.7, 0.0875],
    ],
    marriedBrackets: [
      [0, 82500, 0, 0.0335],
      [82500, 199450, 2763.75, 0.066],
      [199450, 304000, 10482.45, 0.076],
      [304000, Infinity, 18428.25, 0.0875],
    ],
  },
  VI: { name: "Virgin Islands", abbreviation: "VI" },
  VA: {
    name: "Virginia",
    abbreviation: "VA",
    // source: https://www.tax.virginia.gov/sites/default/files/taxforms/withholding/any/employer-withholding-tables-january-2027-and-later-any.pdf
    // ignoring exemptions
    standardDeduction: 9200,
    marriedStandardDeduction: 18400,
    brackets: [
      [0, 3000, 0, 0.02],
      [3000, 5000, 60, 0.03],
      [5000, 17000, 120, 0.05],
      [17000, Infinity, 720, 0.0575],
    ],
  },
  WA: { name: "Washington", abbreviation: "WA", flatTax: 0 },
  WV: {
    name: "West Virginia",
    abbreviation: "WV",
    // SB 392, retroactive to Jan 1 2026: https://code.wvlegislature.gov/11-21-4J/
    // no standard deduction
    brackets: [
      [0, 10000, 0, 0.0211],
      [10000, 25000, 211, 0.0281],
      [25000, 40000, 632.5, 0.0316],
      [40000, 60000, 1106.5, 0.0422],
      [60000, Infinity, 1950.5, 0.0458],
    ],
  },
  WI: {
    name: "Wisconsin",
    abbreviation: "WI",
    // 2027 amounts not published yet; these are 2026: https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/
    standardDeduction: 13960,
    marriedStandardDeduction: 25840,
    brackets: [
      [0, 15110, 0, 0.035],
      [15110, 51950, 528.85, 0.044],
      [51950, 332720, 2149.81, 0.053],
      [332720, Infinity, 17030.62, 0.0765],
    ],
    marriedBrackets: [
      [0, 20150, 0, 0.035],
      [20150, 69260, 705.25, 0.044],
      [69260, 443630, 2866.09, 0.053],
      [443630, Infinity, 22707.7, 0.0765],
    ],
  },
  WY: { name: "Wyoming", abbreviation: "WY", flatTax: 0 },
};
