import type { ReactNode } from "react";
import Chevron from "./Chevron";
import styles from "../../styles/Results.module.scss";

interface FormRowProps {
  title: string;
  /** What is entered now, shown while the row is closed */
  value: string;
  /** Matches the row to its color in the chart */
  color?: string;
  defaultOpen?: boolean;
  hint?: string;
  children: ReactNode;
}

/** A group of form fields that opens and closes. Put several inside FormRows. */
export const FormRow = ({
  title,
  value,
  color,
  defaultOpen = false,
  hint,
  children,
}: FormRowProps) => (
  <details className={styles.row} open={defaultOpen}>
    <summary>
      {color && (
        <span className={styles.swatch} style={{ background: color }} />
      )}
      <span className={styles.rowTitle}>{title}</span>
      <span className={styles.rowValue}>{value}</span>
      <Chevron />
    </summary>
    <div className={styles.rowBody}>
      <div className={styles.fields}>{children}</div>
      {hint && <p className={styles.hint}>{hint}</p>}
    </div>
  </details>
);

export const FormRows = ({ children }: { children: ReactNode }) => (
  <div className={styles.rows}>{children}</div>
);
