import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ProductionIcon as Icon } from "./ProductionArt";
import styles from "./Production.module.css";

const periods = [
  { value: "all", label: "Todo el período" },
  { value: "month", label: "Creados este mes" },
  { value: "30days", label: "Últimos 30 días" },
] as const;

export type Period = typeof periods[number]["value"];

export default function ProductionPeriod({ value, onChange }: { value: Period; onChange: (value: Period) => void }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const options = useRef<(HTMLButtonElement | null)[]>([]);
  const initialFocus = useRef(0);
  const selectedIndex = periods.findIndex(period => period.value === value);
  const lastIndex = periods.length - 1;

  useEffect(() => {
    if (!open) return;
    options.current[initialFocus.current]?.focus({ preventScroll: true });
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);

  function openAt(index: number) {
    initialFocus.current = index;
    setOpen(true);
  }

  function closeToTrigger() {
    setOpen(false);
    trigger.current?.focus();
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const destinations: Record<string, number> = {
      ArrowDown: (index + 1) % periods.length,
      ArrowUp: (index + lastIndex) % periods.length,
      Home: 0,
      End: lastIndex,
    };
    if (event.key === "Tab") {
      closeToTrigger();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeToTrigger();
    } else if (Object.hasOwn(destinations, event.key)) {
      event.preventDefault();
      options.current[destinations[event.key]]?.focus();
    }
  }

  return <div className={styles.period} ref={container} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }}>
    <button ref={trigger} type="button" className={styles.periodTrigger}
      aria-label={`Período de creación de los lotes, ${periods[selectedIndex].label}`}
      aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
      onClick={() => open ? setOpen(false) : openAt(selectedIndex)}
      onKeyDown={event => {
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          const index = event.key === "ArrowDown" ? 0 : lastIndex;
          if (open) options.current[index]?.focus();
          else openAt(index);
        }
      }}>
      <Icon name="calendar" />
      <span>{periods[selectedIndex].label}</span>
      <span className={styles.periodChevron}><Icon name="chevron" /></span>
    </button>
    {open && <div id={menuId} role="menu" aria-label="Período de creación de los lotes" className={styles.periodMenu}>
      {periods.map((period, index) => <button key={period.value} type="button" role="menuitemradio" tabIndex={-1}
        ref={element => { options.current[index] = element; }}
        aria-checked={period.value === value} onKeyDown={event => moveFocus(event, index)}
        onClick={() => { onChange(period.value); closeToTrigger(); }}>
        {period.label}
        {period.value === value && <Icon name="check" />}
      </button>)}
    </div>}
  </div>;
}
