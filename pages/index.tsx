import type { InferGetStaticPropsType } from "next";
import Link from "next/link";
import styles from "../styles/Home.module.scss";
import { Header, Footer, SplitBar } from "../src/components";
import {
  FREQUENCIES,
  PAY_SCHEDULE,
  TAX_CLASSES,
  TAX_YEAR,
} from "../src/utils/constants";
import { computePaycheck, splitPaycheck } from "../src/utils/paycheck_utils";
import { formatCurrency, formatDollars } from "../src/utils";

const SECTIONS = [
  {
    label: "Calculators",
    tools: [
      {
        href: "/paycheck",
        title: "Paycheck",
        description: "See your take-home pay after taxes and savings",
      },
      {
        href: "/learn/money-flow",
        title: "Where to put my money",
        description: "Find out where your next dollar should go",
      },
      {
        href: "/retirement/fire",
        title: "FIRE",
        description: "Find the number that lets you stop working",
      },
    ],
  },
  {
    label: "Retirement",
    tools: [
      {
        href: "/retirement/income",
        title: "Retirement income",
        description: "Plan withdrawals, taxes and required distributions",
      },
      {
        href: "/retirement/savings-optimizer",
        title: "401k optimizer",
        description: "Spread your contributions across the year",
      },
      {
        href: "/retirement/roth-vs-traditional",
        title: "Roth vs Traditional",
        description: "Compare what each leaves you after tax",
      },
      {
        href: "/retirement/roth-conversion-ladder",
        title: "Roth conversion ladder",
        description: "Convert year by year to lower lifetime tax",
      },
    ],
  },
  {
    label: "Learn",
    tools: [
      {
        href: "/learn/why-invest",
        title: "Why invest?",
        description: "See compounding at work, and the cost of waiting",
      },
      {
        href: "/learn/why-retirement-account",
        title: "Why a retirement account?",
        description: "How a 401k or IRA beats a taxable account",
      },
      {
        href: "/learn/three-fund-portfolio",
        title: "3-fund portfolio",
        description: "A simple mix of US stocks, global stocks and bonds",
      },
      {
        href: "/learn/tax-rates",
        title: "Federal income tax",
        description: "How brackets work, and what you really pay",
      },
      {
        href: "/learn/capital-gains",
        title: "Capital gains and dividends",
        description: "When gains are taxed at 0%, 15% or 20%",
      },
      {
        href: "/learn/dca-vs-lump-sum",
        title: "DCA vs lump sum",
        description: "Invest a windfall at once, or spread it out?",
      },
    ],
  },
];

const EXAMPLE_SALARY = 60000;

/** Works out the example when the site is built, so it always uses current tax rules. */
export function getStaticProps() {
  const results = computePaycheck({
    salary: EXAMPLE_SALARY,
    bonus: 0,
    bonusEligible: false,
    paySchedule: PAY_SCHEDULE.BIWEEKLY,
    taxClass: TAX_CLASSES.SINGLE,
    usState: "None",
    localTaxes: {},
    t401kContribution: 0,
    tIRAContribution: 0,
    medicalContribution: 0,
    medicalContributionFrequency: FREQUENCIES.PAYCHECK,
    commuterContribution: 0,
    commuterContributionFrequency: FREQUENCIES.PAYCHECK,
    hsaContribution: 0,
    hsaContributionFrequency: FREQUENCIES.PAYCHECK,
    otherPreTaxContribution: 0,
    otherPreTaxContributionFrequency: FREQUENCIES.PAYCHECK,
    r401kContribution: 0,
    at401kContribution: 0,
    rIRAContribution: 0,
    sppContribution: 0,
    otherPostTaxContribution: 0,
    otherPostTaxContributionFrequency: FREQUENCIES.PAYCHECK,
  });
  return {
    props: {
      takeHome: formatCurrency(results.takeHomePay_paycheck),
      parts: splitPaycheck(results),
    },
  };
}

const Home = ({
  takeHome,
  parts,
}: InferGetStaticPropsType<typeof getStaticProps>) => (
  <div className={styles.container}>
    <Header />

    <main>
      <div className={styles.hero}>
        <div className={styles.heroInner}>
          <div className={styles.pitch}>
            <h1>Know what your money will do</h1>
            <p>
              Free calculators for your paycheck, investments and retirement,
              using {TAX_YEAR} tax rules.
            </p>
            <div className={styles.buttons}>
              <Link href="/paycheck" className="btn btn-primary">
                Check my paycheck
              </Link>
              <Link href="/retirement/income" className={styles.secondButton}>
                Plan my retirement
              </Link>
            </div>
          </div>
          <div className={styles.example}>
            <p>
              Example: a {formatDollars(EXAMPLE_SALARY)} salary, before state
              tax
            </p>
            <p className={styles.exampleValue}>
              {takeHome} <span>every two weeks</span>
            </p>
            <SplitBar parts={parts} />
          </div>
        </div>
      </div>

      <div className={styles.sections}>
        {SECTIONS.map((section) => (
          <section key={section.label}>
            <h2>{section.label}</h2>
            <ul>
              {section.tools.map((tool) => (
                <li key={tool.href}>
                  <Link href={tool.href} className={styles.tool}>
                    <span>
                      <strong>{tool.title}</strong>
                      <span>{tool.description}</span>
                    </span>
                    <svg
                      aria-hidden="true"
                      width="20"
                      height="20"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>

    <Footer />
  </div>
);

export default Home;
