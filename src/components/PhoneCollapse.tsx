import { useId, useState } from "react";
import type { ReactNode } from "react";
import Chevron from "./Chevron";
import styles from "../../styles/Results.module.scss";

interface PhoneCollapseProps {
  label: string;
  children: ReactNode;
}

/** Hides long results behind a button on phones. Wider screens always show them. */
const PhoneCollapse = ({ label, children }: PhoneCollapseProps) => {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        type="button"
        className={styles.collapseButton}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {label}
        <Chevron />
      </button>
      <div
        id={id}
        className={`${styles.collapse} ${open ? "" : styles.collapsed}`}
      >
        {children}
      </div>
    </>
  );
};

export default PhoneCollapse;
