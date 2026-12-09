import { useEffect } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { trackLocation } from "../lib/resume.js";
import UserMenu from "./UserMenu.jsx";

export default function Layout() {
  const location = useLocation();

  useEffect(() => {
    trackLocation(location.key);
  }, [location.key]);

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand-link">
          Book Club Notes
        </Link>
        <UserMenu />
      </header>
      <Outlet />
    </div>
  );
}
