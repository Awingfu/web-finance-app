import styles from "../../styles/Results.module.scss";

export interface SplitBarPart {
  label: string;
  value: number;
  color: string;
}

const formatShare = (share: number) =>
  share > 0 && share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`;

/** One bar split into colored parts, with a legend showing each part's share. */
const SplitBar = ({ parts }: { parts: SplitBarPart[] }) => {
  const visible = parts.filter((part) => part.value > 0);
  const total = visible.reduce((sum, part) => sum + part.value, 0);
  if (total <= 0) return null;

  return (
    <div>
      <div className={styles.bar} aria-hidden="true">
        {visible.map((part) => (
          <span
            key={part.label}
            style={{ flexGrow: part.value, background: part.color }}
          />
        ))}
      </div>
      <ul className={styles.barLegend}>
        {visible.map((part) => (
          <li key={part.label}>
            <span
              className={styles.swatch}
              style={{ background: part.color }}
            />
            {part.label} {formatShare(part.value / total)}
          </li>
        ))}
      </ul>
    </div>
  );
};

export default SplitBar;
