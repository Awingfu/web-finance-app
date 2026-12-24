import { useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/router";
import { NavDropdown, Offcanvas } from "react-bootstrap";
import { prefix } from "../utils";
import { useTheme } from "../utils/ThemeContext";
import styles from "../../styles/Layout.module.scss";

type NavLink = { href: string; label: string };
type NavGroup = { group: string; links: NavLink[] };
type NavEntry = NavLink | NavGroup;

const isGroup = (entry: NavEntry): entry is NavGroup => "group" in entry;

const NAV_ENTRIES: NavEntry[] = [
  { href: "/paycheck", label: "Paycheck" },
  {
    group: "Learn",
    links: [
      { href: "/learn/why-invest", label: "Why Invest?" },
      {
        href: "/learn/why-retirement-account",
        label: "Why Retirement Account?",
      },
      {
        href: "/learn/three-fund-portfolio",
        label: "3-Fund Portfolio",
      },
      {
        href: "/learn/tax-rates",
        label: "How Federal Tax Works",
      },
      {
        href: "/learn/capital-gains",
        label: "Capital Gains & Qualified Dividends",
      },
      {
        href: "/learn/money-flow",
        label: "Where to Put My Money",
      },
      {
        href: "/learn/dca-vs-lump-sum",
        label: "DCA vs Lump Sum",
      },
    ],
  },
  {
    group: "Retirement",
    links: [
      { href: "/retirement/savings-optimizer", label: "401k Optimizer" },
      { href: "/retirement/income", label: "Retirement Income" },
      { href: "/retirement/roth-vs-traditional", label: "Roth vs Traditional" },
      {
        href: "/retirement/roth-conversion-ladder",
        label: "Roth Conversion Ladder",
      },
      { href: "/retirement/fire", label: "FIRE Calculator" },
    ],
  },
  { href: "/faq", label: "FAQ" },
];

const Icon = ({ children }: { children: ReactNode }) => (
  <svg
    aria-hidden="true"
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const NavigationBar = () => {
  const [showDrawer, setShowDrawer] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useRouter();
  const closeDrawer = () => setShowDrawer(false);

  const menuLink = ({ href, label }: NavLink) => (
    <Link
      key={href}
      href={href}
      className={`${styles.menuLink} ${pathname === href ? styles.menuLinkActive : ""}`}
      aria-current={pathname === href ? "page" : undefined}
      onClick={closeDrawer}
    >
      {label}
    </Link>
  );

  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href="/" className={styles.brand}>
          <Image src={`${prefix}/favicon.ico`} alt="" width={34} height={34} />
          Finance App
        </Link>

        {/* Wide screens: links in the bar */}
        <nav aria-label="Main" className={styles.links}>
          {NAV_ENTRIES.map((entry) =>
            isGroup(entry) ? (
              <NavDropdown
                key={entry.group}
                as="div"
                title={entry.group}
                id={`nav-dropdown-${entry.group.toLowerCase()}`}
                active={entry.links.some((l) => pathname === l.href)}
              >
                {entry.links.map(({ href, label }) => (
                  <NavDropdown.Item
                    key={href}
                    as={Link}
                    href={href}
                    active={pathname === href}
                  >
                    {label}
                  </NavDropdown.Item>
                ))}
              </NavDropdown>
            ) : (
              <Link
                key={entry.href}
                href={entry.href}
                className={`${styles.link} ${pathname === entry.href ? styles.active : ""}`}
                aria-current={pathname === entry.href ? "page" : undefined}
              >
                {entry.label}
              </Link>
            ),
          )}
        </nav>

        <div className={styles.actions}>
          <button
            type="button"
            className={styles.iconButton}
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
          >
            <Icon>
              {theme === "dark" ? (
                <>
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5" />
                </>
              ) : (
                <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />
              )}
            </Icon>
          </button>
          <button
            type="button"
            className={`${styles.iconButton} ${styles.menuButton}`}
            onClick={() => setShowDrawer(true)}
            aria-label="Open menu"
          >
            <Icon>
              <path d="M4 7h16M4 12h16M4 17h16" />
            </Icon>
          </button>
        </div>
      </div>

      {/* Phones: the same links in a side menu */}
      <Offcanvas
        show={showDrawer}
        onHide={closeDrawer}
        placement="end"
        aria-label="Menu"
        style={{ width: "min(80%, 340px)" }}
      >
        <Offcanvas.Header closeButton>
          <Offcanvas.Title>Menu</Offcanvas.Title>
        </Offcanvas.Header>
        <Offcanvas.Body className="pt-0">
          <nav aria-label="Main">
            {NAV_ENTRIES.map((entry) =>
              isGroup(entry) ? (
                <div key={entry.group}>
                  <p className={styles.menuGroup}>{entry.group}</p>
                  {entry.links.map(menuLink)}
                </div>
              ) : (
                menuLink(entry)
              ),
            )}
          </nav>
        </Offcanvas.Body>
      </Offcanvas>
    </header>
  );
};

export default NavigationBar;
