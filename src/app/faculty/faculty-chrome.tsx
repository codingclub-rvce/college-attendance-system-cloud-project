"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Drawer } from "vaul";
import {
  CalendarBlankIcon,
  ChartBarIcon,
  CloudIcon,
  GearSixIcon,
  ListIcon,
  UsersThreeIcon,
  XIcon,
} from "@phosphor-icons/react";
import { SignOutButton } from "@/features/faculty-access/login-form";
import { CollegeMark } from "@/features/brand/brand";
import { TabNav } from "@/features/faculty-ui/tabs";
import { ThemeToggle } from "@/features/faculty-ui/theme-toggle";
import { FacultyScroll } from "./faculty-feedback";

type Section = "classes" | "students" | "reports" | "cloud" | "settings" | "home";

function sectionOf(pathname: string): Section {
  if (pathname.startsWith("/faculty/students")) return "students";
  if (pathname.startsWith("/faculty/reports")) return "reports";
  if (pathname.startsWith("/faculty/cloud")) return "cloud";
  if (pathname.startsWith("/faculty/settings")) return "settings";
  if (
    pathname === "/faculty" ||
    pathname.startsWith("/faculty/classes") ||
    pathname.startsWith("/faculty/courses")
  ) {
    return "classes";
  }
  return "home";
}

const LINKS = [
  { href: "/faculty", label: "Classes", section: "classes", Icon: CalendarBlankIcon },
  { href: "/faculty/students", label: "Students", section: "students", Icon: UsersThreeIcon },
  { href: "/faculty/reports", label: "Reports", section: "reports", Icon: ChartBarIcon },
  { href: "/faculty/cloud", label: "Cloud Map", section: "cloud", Icon: CloudIcon },
  { href: "/faculty/settings", label: "Settings", section: "settings", Icon: GearSixIcon },
] as const;

function MobileMenu({ section, facultyName }: { section: Section; facultyName?: string }) {
  const [open, setOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  return (
    <Drawer.Root open={open} onOpenChange={setOpen} direction="left">
      <button
        type="button"
        className="btn btn-secondary btn-icon mobile-menu-trigger"
        aria-label="Open menu"
        onClick={(event) => {
          setContainer(event.currentTarget.closest<HTMLElement>(".website"));
          setOpen(true);
        }}
      >
        <ListIcon size={20} weight="bold" aria-hidden />
      </button>
      <Drawer.Portal container={container}>
        <Drawer.Overlay className="drawer-overlay" />
        <Drawer.Content className="drawer-content drawer-left">
          <header className="drawer-header">
            <div>
              <Drawer.Title className="drawer-title">Menu</Drawer.Title>
              <Drawer.Description className="drawer-description">
                {facultyName ? `RVCE Faculty · ${facultyName}` : "RVCE Faculty Portal"}
              </Drawer.Description>
            </div>
            <Drawer.Close asChild>
              <button type="button" className="btn btn-secondary btn-icon" aria-label="Close menu">
                <XIcon size={18} aria-hidden />
              </button>
            </Drawer.Close>
          </header>
          <nav className="side-nav" aria-label="Faculty portal">
            {LINKS.map(({ href, label, section: key, Icon }) => (
              <Link
                key={href}
                href={href}
                className="side-link"
                aria-current={section === key ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <Icon size={20} aria-hidden />
                {label}
              </Link>
            ))}
          </nav>
          <div className="side-foot">
            <ThemeToggle />
            <span className="website-muted">Theme</span>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export function FacultyChrome({
  children,
  facultyName,
}: {
  children: ReactNode;
  facultyName?: string;
}) {
  const pathname = usePathname();
  if (pathname.startsWith("/faculty/login")) return <>{children}</>;
  const section = sectionOf(pathname);
  return (
    <main className="website-shell website-admin">
      <FacultyScroll />
      <header className="website-header website-admin-header">
        <MobileMenu section={section} facultyName={facultyName} />
        <div className="website-admin-heading">
          <CollegeMark size="sm" />
          <p className="sx-eyebrow">
            RVCE · Faculty Portal{facultyName ? ` · ${facultyName}` : ""}
          </p>
        </div>
        <div className="website-admin-nav">
          <TabNav
            label="Faculty portal"
            items={[
              { href: "/faculty", label: "Classes", active: section === "classes" },
              { href: "/faculty/students", label: "Students", active: section === "students" },
              { href: "/faculty/reports", label: "Reports", active: section === "reports" },
              { href: "/faculty/cloud", label: "Cloud Map", active: section === "cloud" },
              { href: "/faculty/settings", label: "Settings", active: section === "settings" },
            ]}
          />
        </div>
        <div className="website-admin-actions">
          <ThemeToggle />
          <SignOutButton />
        </div>
      </header>
      {children}
    </main>
  );
}
