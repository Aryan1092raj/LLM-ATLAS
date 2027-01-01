import React from "react";
import { NavLink, Outlet } from "react-router-dom";
import "./LearnLayout.css";

const TABS = [
  ["/families", "Families"],
  ["/timeline", "Timeline"],
  ["/explore", "3D Map"],
  ["/methodology", "Methodology"]
];

/** One Learn section: the same tabs above four pages that keep their own URLs. */
export default function LearnLayout() {
  return (
    <>
      <nav className="learn-tabs" aria-label="Learn">
        {TABS.map(([to, label]) => (
          <NavLink key={to} to={to} className={({ isActive }) => `learn-tabs__link ${isActive ? "is-active" : ""}`}>{label}</NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  );
}
