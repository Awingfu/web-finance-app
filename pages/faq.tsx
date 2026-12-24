import Link from "next/link";
import { Accordion } from "react-bootstrap";
import styles from "../styles/Home.module.scss";
import { Header, Footer } from "../src/components";
import {
  _401k_numbers_last_updated,
  _401k_maximum_contribution_individual,
  _401k_catchup,
  _401k_maximum_contribution_individual_over50,
  _401k_catchup_60_to_63,
  _401k_maximum_contribution_individual_60_to_63,
  _401k_roth_catchup_wage_threshold,
  _401k_maximum_contribution_total,
  _IRA_maximum_contribution_individual,
  _IRA_catchup,
  _IRA_maximum_contribution_individual_over50,
  maximum_HSA_contribution,
  maximum_HSA_contribution_family,
  HSA_catchup_contribution,
  maximum_FSA_contribution,
  _IRA_roth_phase_out_income_start_single,
  _IRA_roth_phase_out_income_limit_single,
  _IRA_roth_phase_out_income_start_married_joint,
  _IRA_roth_phase_out_income_limit_married_joint,
  TAX_YEAR,
} from "../src/utils/constants";
import {
  INCOME_LAST_UPDATED,
  STANDARD_DEDUCTION_SINGLE,
  STANDARD_DEDUCTION_MFJ,
} from "../src/utils/retirement_income_utils";
import { FICA_INCOME_CAP } from "../src/utils/withholdings_federal";
import { ROTH_TRAD_LAST_UPDATED } from "../src/utils/roth_traditional_utils";
import {
  LTCG_BRACKETS_SINGLE as LTCG_SINGLE,
  LTCG_BRACKETS_MFJ as LTCG_MFJ,
} from "../src/utils/retirement_tax_tables";
import { formatCurrency } from "../src/utils";

const formatDollars = (n: number) => `$${n.toLocaleString("en-US")}`;

interface FaqItem {
  id: string;
  question: string;
  answer: React.ReactNode;
}

interface FaqSection {
  page: string;
  href: string;
  items: FaqItem[];
}

const FAQ_SECTIONS: FaqSection[] = [
  {
    page: "Paycheck Calculator",
    href: "/paycheck",
    items: [
      {
        id: "payroll-vs-income-tax",
        question:
          "What is the difference between income tax and payroll tax (FICA)?",
        answer: (
          <>
            <p>
              <strong>Income tax</strong> (federal and state) is a tax on your
              earnings that funds general government operations. The amount you
              owe depends on your total taxable income and filing status, and is
              calculated when you file your annual tax return.
            </p>
            <p>
              <strong>Payroll taxes (FICA)</strong> are separate taxes that
              specifically fund Social Security and Medicare. They are:
            </p>
            <ul>
              <li>
                <strong>Social Security:</strong> 6.2% of gross wages up to the
                annual wage base ({formatDollars(FICA_INCOME_CAP)} in {TAX_YEAR}
                ). Once you hit that cap, no further Social Security tax is
                withheld for the rest of the year.
              </li>
              <li>
                <strong>Medicare:</strong> 1.45% of all gross wages, plus an
                additional 0.9% on wages above $200,000 (single) or $250,000
                (married filing jointly).
              </li>
            </ul>
            <p>
              Your employer also pays a matching 6.2% Social Security and 1.45%
              Medicare on your behalf — those amounts are not reflected in your
              paycheck.
            </p>
          </>
        ),
      },
      {
        id: "fica-gross-income",
        question:
          "Which pre-tax deductions reduce Social Security and Medicare?",
        answer: (
          <>
            <p>
              Medical insurance, HSA/FSA, and commuter benefits paid through
              payroll <strong>reduce</strong> the wages subject to FICA (Social
              Security and Medicare). Contributions to a 401k or traditional IRA{" "}
              <strong>do not</strong>. This calculator also assumes that
              &quot;Other Pre-Tax&quot; deductions do not.
            </p>
            <p>
              This is different from federal and state income tax withholding,
              which are calculated on your <strong>taxable income</strong> after
              all pre-tax deductions are subtracted.
            </p>
            <p>
              For example, if you earn $80,000 and contribute 10% to a
              traditional 401k:
            </p>
            <ul>
              <li>
                Federal and state income tax is withheld on{" "}
                <strong>$72,000</strong> (gross minus $8,000 401k contribution)
              </li>
              <li>
                Social Security and Medicare are still withheld on the full{" "}
                <strong>$80,000</strong>
              </li>
            </ul>
            <p>
              One benefit: your 401k basis for Social Security purposes reflects
              your full earnings, and Roth conversions later are not subject to
              FICA again.
            </p>
          </>
        ),
      },
      {
        id: "withholding-vs-actual-tax",
        question:
          "What is the difference between withholding and my actual tax liability?",
        answer: (
          <>
            <p>
              <strong>Withholding</strong> is the amount your employer sends to
              the government from each paycheck as a prepayment toward your
              estimated tax bill. It is based on your W-4 elections and the IRS
              withholding tables — it is an approximation, not your final tax
              owed.
            </p>
            <p>
              <strong>Actual tax liability</strong> is the true amount you owe
              for the year, calculated when you file your return. It accounts
              for your full income picture — investment income, deductions,
              credits, life changes, and more.
            </p>
            <p>
              If too much was withheld during the year, you get a refund. If too
              little was withheld, you owe the difference (and may owe a
              penalty). The goal of withholding is to get as close to your
              actual liability as possible.
            </p>
          </>
        ),
      },
      {
        id: "federal-accuracy",
        question:
          "How accurate are the federal tax estimates in this calculator?",
        answer: (
          <>
            <p>
              Federal income tax withholding is calculated using the{" "}
              <strong>IRS Publication 15-T withholding tables</strong> (updated
              for {TAX_YEAR}), which is the same method employers use. This
              gives a very accurate estimate of the federal income tax withheld
              from each paycheck.
            </p>
            <p>
              Social Security and Medicare withholding are also computed using
              the official rates and income caps.
            </p>
            <p>
              That said, some factors are not accounted for and may affect your
              actual withholding:
            </p>
            <ul>
              <li>Additional withholding elected on your W-4 (Step 4c)</li>
              <li>Multiple jobs adjustments (W-4 Step 2)</li>
              <li>Dependent credits claimed on the W-4</li>
              <li>Itemized deductions beyond the standard deduction</li>
            </ul>
          </>
        ),
      },
      {
        id: "401k-limits",
        question: `What are the ${_401k_numbers_last_updated} 401k contribution limits?`,
        answer: (
          <>
            <p>There are two separate 401k limits to be aware of:</p>
            <p>
              <strong>Elective deferral limit</strong> — the maximum you can
              contribute from your own paycheck across traditional and Roth 401k
              combined:
            </p>
            <ul>
              <li>
                Under 50:{" "}
                {formatCurrency(_401k_maximum_contribution_individual)}
              </li>
              <li>
                50 or older (catch-up):{" "}
                {formatCurrency(_401k_maximum_contribution_individual_over50)}{" "}
                (an extra {formatCurrency(_401k_catchup)})
              </li>
              <li>
                Turning 60, 61, 62, or 63 this year:{" "}
                {formatCurrency(_401k_maximum_contribution_individual_60_to_63)}{" "}
                (an extra {formatCurrency(_401k_catchup_60_to_63)})
              </li>
            </ul>
            <p>
              If you earned more than{" "}
              {formatDollars(_401k_roth_catchup_wage_threshold)} from the same
              employer last year, your catch-up contributions must go into the
              Roth 401k.
            </p>
            <p>
              <strong>Annual additions limit</strong> — the cap on <em>all</em>{" "}
              contributions to a 401k including your elective deferrals,
              after-tax (Mega Backdoor Roth) contributions, and any employer
              match or profit sharing:
            </p>
            <ul>
              <li>
                Under 50: {formatCurrency(_401k_maximum_contribution_total)}
              </li>
              <li>
                50 or older (catch-up):{" "}
                {formatCurrency(
                  _401k_maximum_contribution_total + _401k_catchup,
                )}
              </li>
              <li>
                Turning 60, 61, 62, or 63 this year:{" "}
                {formatCurrency(
                  _401k_maximum_contribution_total + _401k_catchup_60_to_63,
                )}
              </li>
            </ul>
            <p>
              The Mega Backdoor Roth strategy uses after-tax contributions to
              fill the gap between your elective deferrals and the annual
              additions limit. The available room depends on how much your
              employer contributes.
            </p>
          </>
        ),
      },
      {
        id: "ira-limits",
        question: "What are the IRA contribution limits?",
        answer: (
          <>
            <p>
              Your combined contributions across{" "}
              <strong>all traditional and Roth IRAs</strong> cannot exceed:
            </p>
            <ul>
              <li>
                Under 50: {formatCurrency(_IRA_maximum_contribution_individual)}
                /year
              </li>
              <li>
                50 or older (catch-up):{" "}
                {formatCurrency(_IRA_maximum_contribution_individual_over50)}
                /year (an extra {formatCurrency(_IRA_catchup)})
              </li>
            </ul>
            <p>A few additional rules to keep in mind:</p>
            <ul>
              <li>
                <strong>Roth IRA income limits:</strong> your ability to
                contribute to a Roth IRA phases out at higher incomes (
                {formatDollars(_IRA_roth_phase_out_income_start_single)}–
                {formatDollars(_IRA_roth_phase_out_income_limit_single)} for
                single filers;{" "}
                {formatDollars(_IRA_roth_phase_out_income_start_married_joint)}–
                {formatDollars(_IRA_roth_phase_out_income_limit_married_joint)}{" "}
                for married filing jointly in {_401k_numbers_last_updated}).
                Above the limit you cannot contribute directly, though a
                Backdoor Roth conversion is an option.
              </li>
              <li>
                <strong>Traditional IRA deductibility:</strong> contributions
                are always allowed, but the tax deduction phases out if you (or
                your spouse) are covered by a workplace retirement plan and your
                income exceeds certain thresholds.
              </li>
              <li>
                You must have earned income at least equal to your contribution
                for the year.
              </li>
            </ul>
          </>
        ),
      },
      {
        id: "hsa-limits",
        question: "What are the HSA and FSA contribution limits?",
        answer: (
          <>
            <p>
              <strong>HSA (Health Savings Account)</strong> — available only if
              you are enrolled in a qualifying High Deductible Health Plan
              (HDHP). Contributions are pre-tax, grow tax-free, and withdrawals
              for qualified medical expenses are tax-free (triple tax
              advantage). Unused balances roll over indefinitely.
            </p>
            <ul>
              <li>
                Self-only coverage: {formatCurrency(maximum_HSA_contribution)}
                /year
              </li>
              <li>
                Family coverage:{" "}
                {formatCurrency(maximum_HSA_contribution_family)}/year
              </li>
              <li>
                55 or older (catch-up): add{" "}
                {formatCurrency(HSA_catchup_contribution)}/year to whichever
                limit applies
              </li>
            </ul>
            <p>
              <strong>FSA (Flexible Spending Account)</strong> —
              employer-sponsored account that also lets you pay for qualified
              medical expenses pre-tax, but with different rules:
            </p>
            <ul>
              <li>
                The IRS limit for a healthcare FSA is{" "}
                {formatDollars(maximum_FSA_contribution)}/year (
                {_401k_numbers_last_updated}); your employer may set a lower
                cap.
              </li>
              <li>
                FSAs are generally <em>use-it-or-lose-it</em> — unused funds do
                not roll over (though employers may offer a grace period or
                allow a small rollover amount).
              </li>
              <li>
                You can have an FSA regardless of your health plan type, but you{" "}
                <strong>cannot</strong> contribute to an HSA while enrolled in a
                general-purpose healthcare FSA.
              </li>
            </ul>
            <p>
              This calculator&apos;s HSA/FSA field applies pre-tax treatment to
              whatever amount you enter. Check with your employer or plan
              documents for which account type you have.
            </p>
          </>
        ),
      },
      {
        id: "state-accuracy",
        question: "How accurate are the state tax estimates?",
        answer: (
          <>
            <p>
              State withholding is an <strong>approximation</strong>. Unlike
              federal withholding, which uses IRS-published payroll withholding
              tables, state estimates here are calculated by applying the
              state&apos;s{" "}
              <strong>income tax brackets and standard deduction</strong>{" "}
              directly to your annualized taxable income.
            </p>
            <p>
              This approach is reasonably accurate for most situations, but
              actual employer withholding may differ because:
            </p>
            <ul>
              <li>
                Many states publish separate withholding tables or percentage
                methods that differ slightly from the statutory tax brackets
              </li>
              <li>
                State rates and standard deductions are for {TAX_YEAR} where the
                state has published them, and {TAX_YEAR - 1} otherwise. They may
                not match the withholding-specific deduction amounts in each
                state&apos;s employer withholding guide
              </li>
              <li>
                Some states (e.g., Arizona) allow employees to choose their own
                withholding percentage
              </li>
              <li>
                Local/city taxes, occupational taxes, and state-specific credits
                are not included
              </li>
            </ul>
            <p>
              For the most accurate state withholding, consult your state&apos;s
              department of revenue withholding tables or your employer&apos;s
              payroll provider.
            </p>
          </>
        ),
      },
    ],
  },
  {
    page: "Retirement Income Planner",
    href: "/retirement/income",
    items: [
      {
        id: "ss-basics",
        question: "How does Social Security work in retirement?",
        answer: (
          <>
            <p>
              Social Security pays you a monthly benefit in retirement based on
              your highest 35 years of indexed earnings. The amount is called
              your <strong>Primary Insurance Amount (PIA)</strong> and is
              calculated by Social Security — you can find your personalized
              estimate at <strong>ssa.gov/myaccount</strong>.
            </p>
            <p>
              <strong>When you claim matters a lot:</strong>
            </p>
            <ul>
              <li>
                <strong>Full Retirement Age (FRA)</strong> is 67 for anyone born
                in 1960 or later. Claiming at FRA gives you 100% of your PIA.
              </li>
              <li>
                <strong>Claim early (age 62):</strong> benefit is reduced by up
                to ~30%. You collect for more years, but each check is smaller
                permanently.
              </li>
              <li>
                <strong>Delay past FRA (up to age 70):</strong> benefit grows by
                8% per year. Waiting from 67 to 70 increases your monthly check
                by 24%.
              </li>
            </ul>
            <p>
              The break-even age for delaying is roughly your mid-to-late 70s —
              if you expect to live longer than that, delaying usually pays off.
              If health or cash-flow is a concern, claiming earlier may make
              more sense.
            </p>
            <p>
              <strong>Is Social Security taxable?</strong> Possibly. Up to 85%
              of your benefit may be subject to federal income tax depending on
              your combined income (AGI + tax-exempt interest + half your SS
              benefit):
            </p>
            <ul>
              <li>
                Single: 50% taxable above $25,000; 85% taxable above $34,000
              </li>
              <li>
                Married filing jointly: 50% taxable above $32,000; 85% taxable
                above $44,000
              </li>
            </ul>
            <p>
              These thresholds are <strong>not inflation-adjusted</strong>, so
              most retirees with other income end up paying tax on 85% of their
              benefit.
            </p>
          </>
        ),
      },
      {
        id: "rmds",
        question:
          "What are Required Minimum Distributions (RMDs) from a 401k or Traditional IRA?",
        answer: (
          <>
            <p>
              The IRS requires you to start withdrawing from tax-deferred
              accounts (traditional 401k, traditional IRA, 403b, etc.) starting
              at <strong>age 73</strong>, or <strong>age 75</strong> if you were
              born in 1960 or later (per the SECURE 2.0 Act). These mandatory
              withdrawals are called{" "}
              <strong>Required Minimum Distributions (RMDs)</strong>.
            </p>
            <p>
              <strong>How the amount is calculated:</strong>
            </p>
            <p>
              Each year, your RMD = account balance ÷ distribution period from
              the IRS Uniform Lifetime Table. The distribution period shrinks
              each year (e.g., 26.5 at age 73, 20.2 at age 80), so the
              percentage you must withdraw increases as you age.
            </p>
            <p>
              <strong>Key facts:</strong>
            </p>
            <ul>
              <li>
                RMDs are taxed as <strong>ordinary income</strong> — the same
                rate as wages.
              </li>
              <li>
                Missing an RMD triggers a penalty of{" "}
                <strong>25% of the amount not withdrawn</strong> (reduced to 10%
                if corrected promptly).
              </li>
              <li>
                <strong>Roth IRAs are exempt</strong> from RMDs during the
                owner&apos;s lifetime — one reason they&apos;re valuable to
                preserve.
              </li>
              <li>
                If you&apos;re still working at that age, you may be able to
                delay RMDs from your current employer&apos;s 401k (but not from
                IRAs or old 401ks).
              </li>
              <li>
                Large RMDs can push you into a higher tax bracket, increase the
                taxable portion of your Social Security, and trigger Medicare
                IRMAA surcharges.
              </li>
            </ul>
            <p>
              The retirement income planner on this site automatically
              calculates RMDs each year using the IRS table and takes them from
              the 401k balance first.
            </p>
          </>
        ),
      },
      {
        id: "ltcg-rates",
        question:
          "What are the tax rates on long-term capital gains and qualified dividends?",
        answer: (
          <>
            <p>
              <strong>Long-term capital gains (LTCG)</strong> apply to assets
              held more than one year before selling.{" "}
              <strong>Qualified dividends</strong> (most dividends from U.S.
              stocks held long enough) are taxed at the same preferential rates.
              Both are taxed separately from — and lower than — ordinary income.
            </p>
            <p>
              <strong>
                {INCOME_LAST_UPDATED} LTCG / Qualified Dividend rates:
              </strong>
            </p>
            <p>Single filers:</p>
            <ul>
              <li>
                <strong>0%</strong> — taxable income up to{" "}
                {formatDollars(LTCG_SINGLE[0][1])}
              </li>
              <li>
                <strong>15%</strong> — taxable income{" "}
                {formatDollars(LTCG_SINGLE[0][1] + 1)} –{" "}
                {formatDollars(LTCG_SINGLE[1][1])}
              </li>
              <li>
                <strong>20%</strong> — taxable income above{" "}
                {formatDollars(LTCG_SINGLE[1][1])}
              </li>
            </ul>
            <p>Married filing jointly:</p>
            <ul>
              <li>
                <strong>0%</strong> — taxable income up to{" "}
                {formatDollars(LTCG_MFJ[0][1])}
              </li>
              <li>
                <strong>15%</strong> — taxable income{" "}
                {formatDollars(LTCG_MFJ[0][1] + 1)} –{" "}
                {formatDollars(LTCG_MFJ[1][1])}
              </li>
              <li>
                <strong>20%</strong> — taxable income above{" "}
                {formatDollars(LTCG_MFJ[1][1])}
              </li>
            </ul>
            <p>
              Taxable income here means your AGI minus the standard deduction ($
              {STANDARD_DEDUCTION_SINGLE.toLocaleString()} for single, $
              {STANDARD_DEDUCTION_MFJ.toLocaleString()} for MFJ in{" "}
              {INCOME_LAST_UPDATED}). LTCG brackets stack on top of your
              ordinary income — so ordinary income fills the bottom of the
              bracket, and gains are taxed at whatever rate applies above that.
            </p>
            <p>
              <strong>Short-term capital gains</strong> (assets held one year or
              less) are taxed as ordinary income at your regular bracket rate —
              no preferential treatment.
            </p>
          </>
        ),
      },
      {
        id: "why-no-dividends",
        question: "Why doesn't the planner separately model dividend income?",
        answer: (
          <>
            <p>
              Because dividends don&apos;t change the tax math — they&apos;re
              already captured by the model. The reason differs by account type:
            </p>
            <p>
              <strong>Taxable brokerage accounts</strong>
            </p>
            <p>
              Qualified dividends are taxed at the same LTCG rates as selling
              shares. Receiving a $15,000 dividend from your brokerage and
              spending it is economically identical to selling $15,000 worth of
              appreciated shares for income — in both cases, you owe LTCG tax on
              the gain portion at the same rate. The planner models brokerage
              withdrawals with LTCG treatment on the gains fraction, so the
              result is already correct whether those dollars came from
              dividends or a sale.
            </p>
            <p>
              Example: you hold $500,000 in a dividend-paying index fund with a
              3% yield. That&apos;s $15,000/year in dividends taxed at LTCG
              rates. If instead you held a non-dividend fund and sold $15,000 of
              shares each year, the tax owed would be the same — the IRS
              doesn&apos;t care which method generated the income, only what
              your gain was.
            </p>
            <p>
              <strong>Traditional retirement accounts (401k, IRA)</strong>
            </p>
            <p>
              Inside a tax-deferred account, dividends, capital gains, and all
              other growth are invisible to the IRS until withdrawal. It
              doesn&apos;t matter if your 401k balance grew because dividends
              were reinvested or because share prices rose — when you withdraw
              $X, you owe ordinary income tax on $X, period. The internal
              mechanics of the account (dividend reinvestment, capital gain
              distributions, fund turnover) have zero tax consequence until the
              money leaves the account. Only the withdrawal amount matters,
              which is exactly what the planner models.
            </p>
            <p>
              <strong>Roth accounts</strong>
            </p>
            <p>
              Same logic: all growth inside a Roth is tax-free regardless of
              whether it came from dividends or price appreciation. The source
              of the growth is irrelevant to the tax calculation.
            </p>
          </>
        ),
      },
      {
        id: "zero-ltcg",
        question:
          "How can I strategically pay 0% tax on long-term capital gains?",
        answer: (
          <>
            <p>
              Since LTCG stack on top of ordinary income, you pay 0% on gains as
              long as your <em>total taxable income</em> stays below the
              threshold ({formatDollars(LTCG_SINGLE[0][1])} single /{" "}
              {formatDollars(LTCG_MFJ[0][1])} MFJ in {INCOME_LAST_UPDATED}). In
              retirement, several windows make this achievable:
            </p>
            <p>
              <strong>The gap years:</strong> The period between when you retire
              and when Social Security + RMDs kick in is often your
              lowest-income window. With little ordinary income, you may have a
              large amount of &quot;room&quot; in the 0% LTCG bracket.
            </p>
            <p>
              <strong>Practical strategies:</strong>
            </p>
            <ul>
              <li>
                <strong>Harvest gains at 0%:</strong> Sell appreciated brokerage
                positions to realize gains tax-free, then immediately buy them
                back. This resets your cost basis higher so future gains are
                smaller. Unlike tax-loss harvesting, there&apos;s no wash-sale
                rule for gains.
              </li>
              <li>
                <strong>Roth conversions in low-income years:</strong> Convert
                traditional 401k / IRA money to Roth while your ordinary income
                is low. You pay ordinary income tax on the conversion now, but
                future growth and withdrawals are tax-free — and you shrink the
                account that will force RMDs later.
              </li>
              <li>
                <strong>Sequence withdrawals tax-efficiently:</strong> In years
                before SS and RMDs, pull from brokerage (LTCG rate) and cash
                first. Keep ordinary income (401k withdrawals) low to preserve
                room in the 0% LTCG bracket.
              </li>
              <li>
                <strong>Watch the SS taxation cliff:</strong> Every extra dollar
                of ordinary income can make up to $0.85 of SS benefits taxable
                too — effectively raising your marginal rate. Staying below the
                SS provisional income thresholds ($34,000 single / $44,000 MFJ)
                protects both sides.
              </li>
            </ul>
            <p>
              Example: a single retiree with $30,000 in ordinary income (401k
              withdrawals) has taxable income of about{" "}
              {formatDollars(30000 - STANDARD_DEDUCTION_SINGLE)} after the
              standard deduction — leaving{" "}
              {formatDollars(
                LTCG_SINGLE[0][1] - (30000 - STANDARD_DEDUCTION_SINGLE),
              )}{" "}
              of room in the 0% LTCG bracket. They can realize up to that much
              in gains completely tax-free that year.
            </p>
          </>
        ),
      },
    ],
  },
  {
    page: "Roth Conversion Ladder",
    href: "/retirement/roth-conversion-ladder",
    items: [
      {
        id: "roth-ladder-what",
        question: "What is a Roth Conversion Ladder and why do people use it?",
        answer: (
          <>
            <p>
              A <strong>Roth Conversion Ladder</strong> is a strategy where you
              systematically convert money from a Traditional IRA or 401k into a
              Roth IRA over several years — one &ldquo;rung&rdquo; at a time.
              Each conversion is a taxable event, but once it has seasoned for
              five years, the converted principal can be withdrawn penalty-free
              at any age.
            </p>
            <p>
              <strong>Why do people use it?</strong>
            </p>
            <ul>
              <li>
                <strong>Early retirement access (FIRE):</strong> Normally,
                withdrawing from a Traditional IRA or 401k before age 59½
                triggers a 10% early withdrawal penalty on top of income tax.
                The ladder sidesteps this by converting money years in advance,
                letting it season, and then withdrawing penalty-free.
              </li>
              <li>
                <strong>Tax bracket optimization:</strong> Rather than waiting
                and taking large, heavily-taxed RMDs from 73 or 75, you convert
                gradually during low-income years — filling up a lower bracket
                (e.g., 12% or 22%) instead of paying 24–32% later.
              </li>
              <li>
                <strong>Reducing future RMDs:</strong> Every dollar converted to
                Roth shrinks the Traditional balance that will eventually be
                subject to Required Minimum Distributions, which can push you
                into higher brackets and increase Social Security taxation.
              </li>
              <li>
                <strong>Tax-free growth forever:</strong> Roth accounts have no
                RMDs during the owner&apos;s lifetime and all growth is
                tax-free. Converting earlier gives more years of tax-free
                compounding.
              </li>
            </ul>
            <p>
              The ideal execution: pay the conversion tax from outside cash (not
              from the converted amount itself) so the full converted dollar
              goes into Roth and grows tax-free. This is why the tool shows
              taxes as an informational cost rather than deducting them from the
              Roth balance.
            </p>
          </>
        ),
      },
      {
        id: "roth-5yr-rule",
        question: "What is the Roth 5-year rule?",
        answer: (
          <>
            <p>
              There are actually <strong>two separate 5-year rules</strong> for
              Roth accounts, and confusing them is common:
            </p>
            <p>
              <strong>1. The earnings 5-year rule</strong> — applies to tax-free
              withdrawal of <em>earnings</em> (growth). Your Roth IRA must have
              been open for at least 5 years before earnings can be withdrawn
              tax-free, even after age 59½. The clock starts January 1 of the
              year of your first Roth IRA contribution or conversion. You only
              have one clock for all your Roth IRAs combined, so opening one
              early locks in the start date.
            </p>
            <p>
              <strong>2. The conversion 5-year rule</strong> — applies to
              penalty-free withdrawal of <em>converted principal</em> before age
              59½. Each Roth conversion starts its own 5-year clock. Converted
              principal (not earnings) can be withdrawn penalty-free after 5
              years, even before 59½. This is the clock the Roth Conversion
              Ladder exploits.
            </p>
            <p>
              <strong>Example:</strong> You convert $50,000 in {TAX_YEAR}. In{" "}
              {TAX_YEAR + 5} (5 years later), you can withdraw that $50,000
              principal penalty-free regardless of your age. The growth on that
              $50,000 must wait until age 59½ (and the earnings 5-year rule is
              also satisfied) to be withdrawn tax-free.
            </p>
            <p>
              <strong>Withdrawal ordering for Roth IRAs:</strong> The IRS treats
              Roth IRA withdrawals in a specific order:
            </p>
            <ol>
              <li>Regular contributions (always penalty and tax-free)</li>
              <li>
                Converted amounts (penalty-free after 5 years per conversion)
              </li>
              <li>
                Earnings (tax and penalty-free only after 59½ + 5-year rule)
              </li>
            </ol>
            <p>
              This ordering is favorable — contributions come out first so you
              can always access what you put in directly. The ladder strategy
              builds a growing pool of converted principal that progressively
              becomes available each year.
            </p>
          </>
        ),
      },
      {
        id: "roth-ladder-timing",
        question: "When should I start a Roth Conversion Ladder?",
        answer: (
          <>
            <p>
              The best time to convert is when your{" "}
              <strong>taxable income is low</strong> — so the conversion is
              taxed at the lowest possible rate. Common windows:
            </p>
            <ul>
              <li>
                <strong>Early retirement gap years:</strong> The period between
                retiring early and when Social Security, pensions, or RMDs
                begin. With little or no ordinary income, you can convert large
                amounts at 10–22% rates.
              </li>
              <li>
                <strong>Career sabbaticals or low-income years:</strong> A year
                of part-time work, parental leave, or a planned career break can
                offer an opportunity to convert at reduced rates.
              </li>
              <li>
                <strong>Before RMDs begin at 73 or 75:</strong> Pre-RMD
                retirement years are often the last chance to do large
                conversions at predictable rates before mandatory withdrawals
                force income higher.
              </li>
            </ul>
            <p>
              <strong>The 5-year lead time matters:</strong> Because each rung
              takes 5 years to season, you need to start converting at least 5
              years before you want penalty-free access. If you retire at 50 and
              want withdrawals at 55, conversions must begin by age 50. Plan the
              ladder in advance — it cannot be rushed.
            </p>
            <p>
              The tool lets you set a &ldquo;Last Conversion Age&rdquo; and
              shows which rungs will season within your horizon, so you can
              verify the timing works before committing to the strategy.
            </p>
          </>
        ),
      },
    ],
  },
  {
    page: "FIRE Calculator",
    href: "/retirement/fire",
    items: [
      {
        id: "fire-what-is-fire-number",
        question: "What is FIRE and how is my FIRE number calculated?",
        answer: (
          <>
            <p>
              <strong>FIRE</strong> stands for{" "}
              <strong>Financial Independence, Retire Early</strong>. The goal is
              to accumulate enough invested assets that your portfolio can
              sustain your lifestyle indefinitely — so you no longer need to
              work for money.
            </p>
            <p>
              Your <strong>FIRE number</strong> is the portfolio size where your
              safe annual withdrawal equals your annual spending:
            </p>
            <p>
              <strong>FIRE number = Annual Spending ÷ Withdrawal Rate</strong>
            </p>
            <p>
              At the default 4% withdrawal rate, the formula simplifies to{" "}
              <strong>Annual Spending × 25</strong>. For example, if you spend
              $50,000/year, your FIRE number is $1,250,000. The 4% rule is based
              on the{" "}
              <strong>
                Trinity Study (1998, updated 2010) and subsequent research
              </strong>
              , which found that a 4% initial withdrawal rate — adjusted for
              inflation each year — historically survived 30+ year retirements
              across most market conditions.
            </p>
            <p>
              You can adjust the withdrawal rate in the calculator. A lower rate
              (e.g., 3–3.5%) gives more margin of safety for very long
              retirements; a higher rate (e.g., 5%) reduces the required
              portfolio but increases the risk of running out of money.
            </p>
          </>
        ),
      },
      {
        id: "fire-variants",
        question: "What is the difference between LeanFIRE, FIRE, and FatFIRE?",
        answer: (
          <>
            <p>
              The FIRE community has developed several variants to accommodate
              different lifestyles and timelines. This calculator shows three:
            </p>
            <ul>
              <li>
                <strong>LeanFIRE:</strong> Full early retirement on a frugal
                budget — modeled here as 75% of your current spending. You reach
                this milestone sooner, but it leaves little room for
                discretionary expenses or unexpected costs.
              </li>
              <li>
                <strong>FIRE:</strong> Full financial independence at your
                current spending level. No work required.
              </li>
              <li>
                <strong>FatFIRE:</strong> Financial independence with extra
                cushion — modeled here as 150% of current spending. Covers a
                more luxurious lifestyle or large unexpected expenses without
                stress.
              </li>
            </ul>
          </>
        ),
      },
      {
        id: "fire-4pct-rule",
        question: "Is the 4% rule still valid, and what are its limitations?",
        answer: (
          <>
            <p>
              The 4% rule holds up well historically but has important
              limitations to understand:
            </p>
            <p>
              <strong>Where it came from:</strong> The Trinity Study (1998)
              tested withdrawal rates against historical U.S. market data and
              found a 4% initial withdrawal rate — increased with inflation each
              year — had a very high success rate over 30-year periods.
            </p>
            <p>
              <strong>Limitations:</strong>
            </p>
            <ul>
              <li>
                <strong>Time horizon:</strong> The original study used 30-year
                periods. If you retire at 40 and live to 90, you need a 50-year
                horizon — many researchers suggest 3–3.5% is safer for very long
                retirements.
              </li>
              <li>
                <strong>Sequence of returns risk:</strong> A market crash early
                in retirement is more damaging than the same crash later. A bad
                first decade can permanently impair a fixed-withdrawal strategy.
              </li>
              <li>
                <strong>U.S. data bias:</strong> The study used U.S. stock and
                bond returns, which were exceptional over the 20th century.
                International diversification helps but historical performance
                varies by country.
              </li>
              <li>
                <strong>Spending flexibility:</strong> Real retirees adapt —
                spending less in down markets and more in good ones. A flexible
                withdrawal strategy can tolerate a higher initial rate than a
                rigid 4%.
              </li>
            </ul>
            <p>
              The calculator uses your chosen withdrawal rate to compute all
              milestones. Adjusting it is the fastest way to stress-test your
              plan.
            </p>
          </>
        ),
      },
      {
        id: "fire-real-return",
        question:
          'What is a "real return rate" and why does the calculator use it instead of a nominal rate?',
        answer: (
          <>
            <p>
              A <strong>real return rate</strong> is your investment return
              after subtracting inflation. The calculator uses real returns so
              that all dollar amounts stay in{" "}
              <strong>today&apos;s purchasing power</strong> — no inflation
              adjustment is needed later.
            </p>
            <p>
              <strong>Example:</strong> If the stock market returns 10% per year
              and inflation is 3%, your real return is approximately 7%. A
              portfolio that grows to $2M in nominal terms may only be worth
              $1.25M in today&apos;s dollars after 15 years of 3% inflation. The
              calculator sidesteps this complexity by working entirely in real
              terms.
            </p>
            <p>
              <strong>Why 7%?</strong> The U.S. stock market has historically
              returned roughly 10% nominally and ~7% after inflation over long
              periods. This is a reasonable central estimate, but the future may
              differ. You can lower the rate to be conservative (e.g., 5–6%) or
              raise it if you expect higher returns.
            </p>
            <p>
              The consequence: because everything is in real terms, the FIRE
              number shown is the amount you need in <em>today&apos;s</em>{" "}
              dollars — your actual nominal portfolio target will be higher if
              you&apos;re still years away from retirement.
            </p>
          </>
        ),
      },
      {
        id: "fire-savings-rate-power",
        question:
          "Why does spending less accelerate FIRE so much more than earning more?",
        answer: (
          <>
            <p>
              Reducing spending hits your FIRE timeline from{" "}
              <strong>two directions at once</strong>, which is why the Savings
              Rate Impact chart bends so sharply:
            </p>
            <ol>
              <li>
                <strong>Your FIRE number shrinks.</strong> Since FIRE number =
                spending ÷ withdrawal rate, every dollar less you spend reduces
                the target portfolio directly (by 25× at a 4% rate).
              </li>
              <li>
                <strong>Your savings rate rises.</strong> Assuming income stays
                constant, the money not spent goes directly into savings,
                accelerating portfolio growth.
              </li>
            </ol>
            <p>
              Earning more only helps on one dimension: it increases savings
              (assuming spending doesn&apos;t rise with income). Spending less
              simultaneously reduces the target AND increases the rate you
              approach it.
            </p>
            <p>
              <strong>Example:</strong> You earn $80,000 and spend $60,000
              (savings rate 25%). Your FIRE number at 4% SWR is $1,500,000.
              <br />
              If you reduce spending by $10,000 to $50,000: savings rate rises
              to 37.5% and FIRE number drops to $1,250,000 — a $250,000 smaller
              target reached with 50% more annual savings. The compounding of
              both effects is what makes the years-to-FIRE curve so steep on the
              left side of the chart.
            </p>
          </>
        ),
      },
    ],
  },
  {
    page: "Roth vs Traditional 401k",
    href: "/retirement/roth-vs-traditional",
    items: [
      {
        id: "roth-vs-trad-inflation",
        question:
          "Shouldn't tax rates or income be adjusted for inflation and future wage growth?",
        answer: (
          <>
            <p>
              No adjustment is needed because the comparison is based on{" "}
              <strong>ratios, not nominal dollar amounts</strong>. The
              break-even rule — Traditional wins if your effective retirement
              rate is below your current marginal rate — holds regardless of
              inflation. Here&apos;s why:
            </p>
            <p>
              If wages and prices both double by the time you retire, your 401k
              balance doubles too. But so does the income that fills each tax
              bracket, and Congress historically indexes brackets to inflation.
              The result is that your{" "}
              <em>
                effective rate on withdrawals stays the same in real terms
              </em>
              . The ratio that drives the decision (current marginal rate vs.
              retirement effective rate) is unchanged whether you work in
              today&apos;s dollars or future dollars.
            </p>
            <p>
              Put another way: inflating every number by the same factor cancels
              out. Comparing today&apos;s rates directly is both accurate and
              simpler than trying to project nominal tax brackets decades into
              the future.
            </p>
            <p>
              The one scenario where this breaks down is if tax <em>policy</em>{" "}
              changes materially — e.g., Congress raises rates across the board.
              That&apos;s why the tool offers a &ldquo;+10%&rdquo; preset and a
              custom bracket editor: to let you stress-test the comparison
              against hypothetical future rate environments.
            </p>
          </>
        ),
      },
    ],
  },
];

function FAQ() {
  return (
    <div className={styles.container}>
      <Header titleName="FAQ" />

      <main style={{ minHeight: "85vh", padding: "2rem 1rem" }}>
        <h1 className="mb-1">Frequently Asked Questions</h1>
        <p className="text-muted mb-4">
          Common questions about how each calculator works.
        </p>

        {FAQ_SECTIONS.map((section) => (
          <section key={section.page} className="mb-5">
            <h2 className="h5 mb-3">
              <Link href={section.href}>{section.page}</Link>
            </h2>
            <Accordion alwaysOpen={false}>
              {section.items.map((item) => (
                <Accordion.Item key={item.id} eventKey={item.id}>
                  <Accordion.Header>{item.question}</Accordion.Header>
                  <Accordion.Body>{item.answer}</Accordion.Body>
                </Accordion.Item>
              ))}
            </Accordion>
          </section>
        ))}
      </main>

      <Footer />
    </div>
  );
}

export default FAQ;
