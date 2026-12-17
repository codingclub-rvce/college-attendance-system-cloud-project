"use client";

import * as Checkbox from "@radix-ui/react-checkbox";
import { CheckIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";

/** shadcn-style checkbox row: label on the left, box on the right, divider between rows. */
export function CheckboxRow({
  checked,
  onCheckedChange,
  children,
  disabled,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <label className="check-row" data-disabled={disabled ? "true" : undefined}>
      <span>{children}</span>
      <Checkbox.Root
        className="check"
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      >
        <Checkbox.Indicator className="check-indicator">
          <CheckIcon size={14} weight="bold" aria-hidden />
        </Checkbox.Indicator>
      </Checkbox.Root>
    </label>
  );
}
