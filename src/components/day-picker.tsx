"use client";

import { DAY_NAMES } from "@/lib/date";
import { Chip } from "./ui/field";

export function DayPicker({ days, onChange }: { days: number[]; onChange: (d: number[]) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">Hari mencuci</legend>
      <div className="flex flex-wrap gap-1.5">{[1, 2, 3, 4, 5, 6, 0].map((d) => <Chip key={d} active={days.includes(d)} onClick={() => onChange(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{DAY_NAMES[d]}</Chip>)}</div>
      {days.length === 0 && <p role="alert" className="mt-1.5 text-xs text-danger">Pilih minimal satu hari.</p>}
    </fieldset>
  );
}
