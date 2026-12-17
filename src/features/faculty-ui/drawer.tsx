"use client";

import { useState, type ReactNode } from "react";
import { Drawer } from "vaul";
import { XIcon, type Icon } from "@phosphor-icons/react";
import { Button } from "./button";

/**
 * Bottom sheet in the shadcn drawer style (vaul). It is rendered inside the portal wrapper so the
 * theme variables apply, and drags down to close.
 */
export function SheetDrawer({
  trigger,
  icon,
  title,
  description,
  children,
}: {
  trigger: string;
  icon?: Icon;
  title: string;
  description: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  return (
    <Drawer.Root open={open} onOpenChange={setOpen}>
      <Button
        variant="primary"
        type="button"
        icon={icon}
        fx="spin"
        onClick={(event) => {
          setContainer(event.currentTarget.closest<HTMLElement>(".website"));
          setOpen(true);
        }}
      >
        {trigger}
      </Button>
      <Drawer.Portal container={container}>
        <Drawer.Overlay className="drawer-overlay" />
        <Drawer.Content className="drawer-content" data-admin-refresh-protect>
          <div className="drawer-handle" aria-hidden />
          <header className="drawer-header">
            <div>
              <Drawer.Title className="drawer-title">{title}</Drawer.Title>
              <Drawer.Description className="drawer-description">{description}</Drawer.Description>
            </div>
            <Drawer.Close asChild>
              <Button type="button" aria-label="Close" className="btn-icon">
                <XIcon size={18} aria-hidden />
              </Button>
            </Drawer.Close>
          </header>
          <div className="drawer-body" data-lenis-prevent data-vaul-no-drag>
            {children(() => setOpen(false))}
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/**
 * Right-hand drawer for filters and exports. The footer stays pinned below the scrolling body;
 * footer buttons can submit a form in the body through its id.
 */
export function SideDrawer({
  trigger,
  icon,
  badge,
  title,
  description,
  children,
  footer,
}: {
  trigger: string;
  icon?: Icon;
  badge?: number;
  title: string;
  description?: string;
  children: (close: () => void) => ReactNode;
  footer?: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  return (
    <Drawer.Root open={open} onOpenChange={setOpen} direction="right">
      <Button
        type="button"
        icon={icon}
        fx="pop"
        onClick={(event) => {
          setContainer(event.currentTarget.closest<HTMLElement>(".website"));
          setOpen(true);
        }}
      >
        {trigger}
        {badge ? <span className="filter-count">{badge}</span> : null}
      </Button>
      <Drawer.Portal container={container}>
        <Drawer.Overlay className="drawer-overlay" />
        <Drawer.Content className="drawer-content drawer-side" data-admin-refresh-protect>
          <header className="drawer-header">
            <div>
              <Drawer.Title className="drawer-title">{title}</Drawer.Title>
              <Drawer.Description className="drawer-description">
                {description ?? "Choose options, then apply them."}
              </Drawer.Description>
            </div>
            <Drawer.Close asChild>
              <Button type="button" aria-label="Close" className="btn-icon">
                <XIcon size={18} aria-hidden />
              </Button>
            </Drawer.Close>
          </header>
          <div className="drawer-body" data-lenis-prevent data-vaul-no-drag>
            {children(() => setOpen(false))}
          </div>
          {footer && <footer className="drawer-footer">{footer(() => setOpen(false))}</footer>}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
