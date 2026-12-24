import type { ReactNode } from "react";
import styles from "../../styles/Results.module.scss";

interface ResultHeadlineProps {
  label: ReactNode;
  value: ReactNode;
  children?: ReactNode;
}

/** The main answer at the top of a results panel, with a short explanation below. */
const ResultHeadline = ({ label, value, children }: ResultHeadlineProps) => (
  <div className={styles.headline}>
    <p className={styles.headlineLabel}>{label}</p>
    <p className={styles.headlineValue}>{value}</p>
    {children && <p>{children}</p>}
  </div>
);

export default ResultHeadline;
