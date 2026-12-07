import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { APP_TITLE, DEPLOY_LABEL } from "../../config/env";

const NAV = [{ to: "/", label: "Documents", end: true }];

export function AdminShell() {
  const { user, logout } = useAuth();

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="brand-block">
          <p className="brand-kicker">Atelier</p>
          <h1 className="brand-title">{APP_TITLE}</h1>
          {DEPLOY_LABEL ? <span className="deploy-label">{DEPLOY_LABEL}</span> : null}
        </div>
        <nav className="admin-nav" aria-label="Admin">
          {NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                isActive ? "nav-link is-active" : "nav-link"
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p className="user-email">
            {user?.actor || "session"}
            {user?.tip ? ` · tip ${String(user.tip).slice(0, 8)}` : ""}
          </p>
          <button type="button" className="btn btn-ghost" onClick={() => logout()}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}
