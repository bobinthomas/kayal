"use client";

import { useEffect, useState } from "react";
import {
  blockAvailability,
  fetchAvailability,
  unblockAvailability,
  type AvailabilityBlock,
} from "@/lib/api";
import {
  formatEventDate,
  menuOptions,
  xmasEvent,
  type MenuOption,
} from "@/data/xmas-event";

function findBlock(
  blocks: AvailabilityBlock[],
  menuOption: MenuOption,
  eventDate: string,
  timeSlot: string,
): AvailabilityBlock | undefined {
  return blocks.find(
    (b) => b.menu_option === menuOption && b.event_date === eventDate && b.time_slot === timeSlot,
  );
}

function ToggleButton({
  blocked,
  busy,
  onClick,
  size = "md",
}: {
  blocked: boolean;
  busy: boolean;
  onClick: () => void;
  size?: "sm" | "md";
}) {
  const padding = size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-xs";
  return (
    <button
      type="button"
      disabled={busy}
      onClick={onClick}
      className={`rounded-full font-semibold text-white disabled:opacity-50 ${padding} ${
        blocked ? "bg-chilli hover:bg-clay" : "bg-curryleaf hover:bg-leaf"
      }`}
    >
      {blocked ? "Closed" : "Open"}
    </button>
  );
}

export default function AvailabilityManager() {
  const [blocks, setBlocks] = useState<AvailabilityBlock[] | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  useEffect(() => {
    fetchAvailability().then((result) => {
      if (result.ok) setBlocks(result.blocks);
    });
  }, []);

  async function toggle(menuOption: MenuOption, eventDate: string, timeSlot: string) {
    if (!blocks) return;
    const key = `${menuOption}|${eventDate}|${timeSlot}`;
    setBusyKey(key);
    const existing = findBlock(blocks, menuOption, eventDate, timeSlot);
    if (existing) {
      const ok = await unblockAvailability(existing.id);
      if (ok) setBlocks((prev) => prev!.filter((b) => b.id !== existing.id));
    } else {
      const ok = await blockAvailability(menuOption, eventDate, timeSlot);
      if (ok) {
        const refreshed = await fetchAvailability();
        if (refreshed.ok) setBlocks(refreshed.blocks);
      }
    }
    setBusyKey(null);
  }

  if (blocks === null) {
    return <p className="text-ink/60">Loading…</p>;
  }

  return (
    <div className="space-y-8">
      {menuOptions.map((option) => (
        <div key={option}>
          <h3 className="font-semibold text-lg text-leaf">{xmasEvent.options[option].label} dates</h3>
          <div className="mt-3 divide-y divide-leaf/10 rounded-2xl border border-leaf/15 bg-white">
            {xmasEvent.options[option].dates.map((date) => {
              return (
                <div key={date} className="flex items-center justify-between gap-4 p-4">
                  <span className="font-semibold text-ink">{formatEventDate(date)}</span>
                  <ToggleButton
                    blocked={Boolean(findBlock(blocks, option, date, ""))}
                    busy={busyKey === `${option}|${date}|`}
                    onClick={() => toggle(option, date, "")}
                  />
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
