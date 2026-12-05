"use client";

import { money, type Overview } from "@/lib/operations";
import styles from "./MonthlySalesChart.module.css";

export default function MonthlySalesChart({ monthly }: { monthly: Overview["monthly"] }) {
  const now = new Date();
  const totals = new Map(monthly.map(row => [row.month, Number(row.total)]));
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - 5 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: date.toLocaleDateString("es-PE", { month: "short" }).replace(".", ""),
      fullLabel: date.toLocaleDateString("es-PE", { month: "long", year: "numeric" }),
      total: totals.get(key) ?? 0,
    };
  });
  const maximum = Math.ceil(Math.max(100, ...months.map(month => month.total)) / 100) * 100;
  const ticks = [1, .75, .5, .25, 0];
  const periodTotal = months.reduce((total, month) => total + month.total, 0);

  return <figure className={styles.figure} aria-label="Ventas confirmadas de los últimos seis meses">
    <figcaption className={styles.caption}>
      <span>Últimos 6 meses</span>
      <strong>{money(periodTotal)}</strong>
    </figcaption>
    <div className={styles.scroll}>
      <div className={styles.chart}>
        <div className={styles.axis} aria-hidden="true">
          {ticks.map(tick => <span key={tick} style={{ top: `${(1 - tick) * 100}%` }}>
            {money(maximum * tick)}
          </span>)}
        </div>
        <div className={styles.plot}>
          <div className={styles.grid} aria-hidden="true">
            {ticks.map(tick => <span key={tick} style={{ top: `${(1 - tick) * 100}%` }} />)}
          </div>
          <div className={styles.columns}>
            {months.map(month => <div key={month.key} className={styles.column}
              aria-label={`${month.fullLabel}, ${money(month.total)}`}>
              <div className={styles.barArea} title={`${month.fullLabel} · ${money(month.total)}`}>
                <span className={styles.value}>
                  <span>S/</span>{" "}<span>{money(month.total).replace("S/", "").trim()}</span>
                </span>
                <div className={styles.bar} data-zero={month.total === 0}
                  style={{ height: `${month.total / maximum * 100}%` }} />
              </div>
              <span className={styles.month} aria-hidden="true">{month.label}</span>
            </div>)}
          </div>
        </div>
      </div>
    </div>
    <p className={styles.period}>
      {months[0].fullLabel} – {months[months.length - 1].fullLabel}
    </p>
  </figure>;
}
