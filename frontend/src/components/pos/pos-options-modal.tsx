"use client";

import { useState } from "react";
import { addMoney, checkSelection, groupRule, type ModifierGroup } from "@/lib/menu-api";
import { formatCurrency } from "@/lib/format";
import { PosModalShell } from "./pos-modal-shell";
import { btnCancel, btnPrimary } from "./pos-payment-modals";

export interface ChosenOption {
  id: string;
  name: string;
  priceDelta: string;
}

/** Menu options picker for one product (size, extras, "no onion"). Checks the same rules the
 * server checks, shows the price as options are picked, and hands back the chosen options. */
export function PosOptionsModal({
  open,
  onClose,
  productName,
  basePrice,
  groups,
  currency,
  onAdd,
}: {
  open: boolean;
  onClose: () => void;
  productName: string;
  basePrice: number;
  groups: ModifierGroup[];
  currency: string;
  onAdd: (chosen: ChosenOption[], unitPrice: number) => void;
}) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [tried, setTried] = useState(false);

  const options = groups.flatMap((g) => g.modifiers.filter((m) => m.active));
  const picked = options.filter((m) => chosen.includes(m.id));
  const unitPrice = addMoney(basePrice.toFixed(2), picked.map((m) => m.priceDelta));
  const error = checkSelection(groups, chosen);

  function toggle(group: ModifierGroup, id: string) {
    setChosen((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      const inGroup = group.modifiers.map((m) => m.id);
      // A "pick 1" group behaves like radio buttons: the new pick replaces the old one.
      if (group.maxSelect === 1) return [...prev.filter((x) => !inGroup.includes(x)), id];
      const count = prev.filter((x) => inGroup.includes(x)).length;
      if (group.maxSelect > 0 && count >= group.maxSelect) return prev;
      return [...prev, id];
    });
  }

  function add() {
    setTried(true);
    if (error) return;
    onAdd(
      picked.map((m) => ({ id: m.id, name: m.name, priceDelta: m.priceDelta })),
      Number(unitPrice),
    );
  }

  return (
    <PosModalShell
      open={open}
      onClose={onClose}
      title={productName}
      footer={
        <>
          <button onClick={onClose} style={btnCancel}>Cancel</button>
          <button onClick={add} style={btnPrimary}>Add · {formatCurrency(Number(unitPrice), currency)}</button>
        </>
      }
    >
      <div className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto p-[17px]">
        {groups.map((g) => (
          <fieldset key={g.id} className="m-0 border-0 p-0">
            <legend className="mb-2 flex w-full items-baseline justify-between">
              <span className="text-[13px] font-extrabold" style={{ color: "var(--app-text)" }}>{g.name}</span>
              <span className="text-[11px] font-semibold" style={{ color: "var(--app-text-disabled)" }}>{groupRule(g)}</span>
            </legend>
            <div className="flex flex-col gap-1.5">
              {g.modifiers
                .filter((m) => m.active)
                .map((m) => {
                  const on = chosen.includes(m.id);
                  const delta = Number(m.priceDelta);
                  return (
                    <label
                      key={m.id}
                      className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2"
                      style={{ border: `1px solid ${on ? "var(--app-success-border)" : "var(--app-border)"}`, background: on ? "var(--app-success-bg)" : "var(--app-surface)" }}
                    >
                      <input type={g.minSelect === 1 && g.maxSelect === 1 ? "radio" : "checkbox"} name={`grp-${g.id}`} checked={on} onChange={() => toggle(g, m.id)} />
                      <span className="flex-1 text-[12.5px] font-semibold" style={{ color: "var(--app-text)" }}>{m.name}</span>
                      {delta !== 0 && (
                        <span className="text-[12px] font-bold" style={{ color: "var(--app-text-muted)" }}>
                          {delta > 0 ? "+" : "−"}
                          {formatCurrency(Math.abs(delta), currency)}
                        </span>
                      )}
                    </label>
                  );
                })}
            </div>
          </fieldset>
        ))}
        {tried && error && (
          <p role="alert" className="m-0 text-[12.5px] font-semibold" style={{ color: "var(--app-danger-strong)" }}>{error}</p>
        )}
      </div>
    </PosModalShell>
  );
}
