import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { APP_TITLE, DEPLOY_LABEL } from "../../config/env";
import { docsListPath } from "../../utils/docsListQuery";

export function AdminShell() {
  const { user, logout } = useAuth();
  useLocation(); // keep Documents link in sync with list query
  const documentsTo = docsListPath();
  const navClass = ({ isActive }) => (isActive ? "nav-link is-active" : "nav-link");

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <div className="brand-block">
          <p className="brand-kicker">Atelier</p>
          <h1 className="brand-title">{APP_TITLE}</h1>
          {DEPLOY_LABEL ? <span className="deploy-label">{DEPLOY_LABEL}</span> : null}
        </div>
        <nav className="admin-nav" aria-label="Admin">
          <NavLink to="/tasks" className={navClass}>
            Tasks
          </NavLink>
          <NavLink to="/backlog" className={navClass}>
            Backlog
          </NavLink>
          <NavLink to={documentsTo} end className={navClass}>
            Documents
          </NavLink>
          <NavLink to="/graveyard" className={navClass}>
            Graveyard
          </NavLink>
          <NavLink to="/directory" className={navClass}>
            Directory
          </NavLink>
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
