import { Link, Outlet } from "react-router-dom";

export default function Layout() {
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand-link">
          Book Club Notes
        </Link>
        <p className="topbar-meta">Demo reader · no sign-in</p>
      </header>
      <Outlet />
    </div>
  );
}
