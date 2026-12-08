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
  formatSlotRange,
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
  const [expanded, setExpanded] = useState<string | null>(null);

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
              const rowKey = `${option}|${date}`;
              const isExpanded = expanded === rowKey;
              return (
                <div key={date} className="p-4">
                  <div className="flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => setExpanded(isExpanded ? null : rowKey)}
                      className="flex items-center gap-2 text-left font-semibold text-ink"
                    >
                      <span className={`inline-block transition-transform ${isExpanded ? "rotate-90" : ""}`}>▸</span>
                      {formatEventDate(date)}
                    </button>
                    <ToggleButton
                      blocked={Boolean(findBlock(blocks, option, date, ""))}
                      busy={busyKey === `${rowKey}|`}
                      onClick={() => toggle(option, date, "")}
                    />
                  </div>

                  {isExpanded && (
                    <div className="mt-4 flex flex-wrap gap-3 pl-6">
                      {xmasEvent.pickupTimeSlots.map((slot) => (
                        <div
                          key={slot}
                          className="flex items-center gap-2 rounded-xl border border-leaf/10 px-3 py-2"
                        >
                          <span className="text-sm font-medium text-ink">{formatSlotRange(slot)}</span>
                          <ToggleButton
                            blocked={Boolean(findBlock(blocks, option, date, slot))}
                            busy={busyKey === `${rowKey}|${slot}`}
                            onClick={() => toggle(option, date, slot)}
                            size="sm"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
