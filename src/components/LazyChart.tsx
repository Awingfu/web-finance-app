import { useEffect, useState } from "react";
import type { ReactElement } from "react";
import { Spinner } from "react-bootstrap";

type Charts = typeof import("./recharts");

// Kept after the first load so switching charts doesn't show the spinner again
let loadedCharts: Charts | null = null;

interface LazyChartProps {
  height: number;
  children: (charts: Charts) => ReactElement;
}

/**
 * Loads the chart library after the page is ready, holding the chart's space
 * until then. Children receive the Recharts components to draw with.
 */
export default function LazyChart({ height, children }: LazyChartProps) {
  const [charts, setCharts] = useState(loadedCharts);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (charts) return;
    let active = true;
    import("./recharts")
      .then((module) => {
        loadedCharts = module;
        if (active) setCharts(module);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [charts]);

  if (!charts) {
    return (
      <div
        className="d-flex align-items-center justify-content-center text-muted"
        style={{ height }}
      >
        {failed ? (
          "The chart couldn't load. Refresh the page to try again."
        ) : (
          <Spinner animation="border" role="status">
            <span className="visually-hidden">Loading chart</span>
          </Spinner>
        )}
      </div>
    );
  }

  const { ResponsiveContainer } = charts;
  return (
    <ResponsiveContainer width="100%" height={height}>
      {children(charts)}
    </ResponsiveContainer>
  );
}
