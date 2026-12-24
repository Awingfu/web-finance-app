import type { ReactNode } from "react";
import Table from "react-bootstrap/Table";
import styles from "../../styles/DataTable.module.scss";

interface DataTableProps {
  /** Names the table for screen readers, e.g. "Income each year" */
  label: string;
  children: ReactNode;
}

/**
 * A table with many number columns. It spreads out when there's room. When
 * there isn't, it scrolls sideways and the first column stays in view.
 */
const DataTable = ({ label, children }: DataTableProps) => (
  <div
    className={styles.wrap}
    role="region"
    aria-label={label}
    // Lets keyboard users scroll it
    tabIndex={0}
  >
    <Table hover className={styles.table}>
      {children}
    </Table>
  </div>
);

export default DataTable;
