"use client";

import JsBarcode from "jsbarcode";
import { useEffect, useRef } from "react";

export default function BarcodeGraphic({ value, className }: { value: string; className?: string }) {
  const barcode = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (barcode.current) {
      JsBarcode(barcode.current, value, {
        format: "CODE128", displayValue: false, width: 2, height: 48, margin: 0,
        marginLeft: 22, marginRight: 22,
      });
    }
  }, [value]);

  return <svg ref={barcode} className={className} preserveAspectRatio="none"
    shapeRendering="crispEdges" aria-hidden="true" />;
}
