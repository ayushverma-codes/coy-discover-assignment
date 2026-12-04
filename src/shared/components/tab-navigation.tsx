"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, Compass } from "lucide-react";

const tabs = [
  {
    href: "/",
    label: "Home",
    Icon: House,
  },
  {
    href: "/discover",
    label: "Discover",
    Icon: Compass,
  },
];

export function TabNavigation() {
  const pathname = usePathname();

  return (
    <nav
      className="bottom-nav"
      aria-label="Main navigation"
    >
      {tabs.map(({ href, label, Icon }) => {
        const active = href === "/"
          ? pathname === "/"
          : pathname.startsWith("/discover");

        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`nav-item ${active ? "nav-active" : ""}`}
          >
            <Icon size={22} strokeWidth={2.3} />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
