import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { APP_TITLE, DEPLOY_LABEL } from "../../config/env";
import { loadDocsListQuery } from "../../utils/docsListQuery";
import { getSkillChangelog } from "../../api/gate";

const SIDEBAR_WIDTH_KEY = "atelier-admin.sidebarWidth";
const DEFAULT_SIDEBAR_PX = 248; // ~15.5rem
const MIN_SIDEBAR_PX = 176;
const MAX_SIDEBAR_PX = 420;

function loadSidebarWidth() {
  try {
    const raw = localStorage.getItem(SIDEBAR_WIDTH_KEY);
    const n = Number(raw);
    if (Number.isFinite(n) && n >= MIN_SIDEBAR_PX && n <= MAX_SIDEBAR_PX) {
      return Math.round(n);
    }
  } catch {
    /* ignore quota / private mode */
  }
  return DEFAULT_SIDEBAR_PX;
}

function saveSidebarWidth(px) {
  try {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(Math.round(px)));
  } catch {
    /* ignore quota / private mode */
  }
}

function clampSidebarWidth(px, viewportWidth = window.innerWidth) {
  // Leave at least ~28rem for the main panel on typical desktops.
  const roomForMain = Math.max(MIN_SIDEBAR_PX, viewportWidth - 448);
  const max = Math.min(MAX_SIDEBAR_PX, roomForMain);
  return Math.min(max, Math.max(MIN_SIDEBAR_PX, Math.round(px)));
}

export function AdminShell() {
  const { user, logout } = useAuth();
  useLocation(); // keep Documents link in sync with list query
  const documentsQuery = loadDocsListQuery("documents");
  const documentsTo = documentsQuery ? `/?${documentsQuery}` : "/";
  const navClass = ({ isActive }) => (isActive ? "nav-link is-active" : "nav-link");

  const dragRef = useRef(null);
  const [sidebarWidth, setSidebarWidth] = useState(loadSidebarWidth);
  const [dragging, setDragging] = useState(false);
  const [skillVersion, setSkillVersion] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const changelog = await getSkillChangelog();
        if (!cancelled && changelog?.version) {
          setSkillVersion(String(changelog.version));
        }
      } catch {
        /* sidebar version is optional */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      setSidebarWidth((w) => clampSidebarWidth(w));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    return () => {
      document.body.classList.remove("is-resizing-sidebar");
    };
  }, []);

  const endDrag = useCallback(() => {
    if (!dragRef.current) return;
    const { width } = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    saveSidebarWidth(width);
    document.body.classList.remove("is-resizing-sidebar");
  }, []);

  const onResizePointerDown = useCallback(
    (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWidth: sidebarWidth,
        width: sidebarWidth,
      };
      setDragging(true);
      document.body.classList.add("is-resizing-sidebar");
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [sidebarWidth]
  );

  const onResizePointerMove = useCallback((event) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const next = clampSidebarWidth(drag.startWidth + (event.clientX - drag.startX));
    drag.width = next;
    setSidebarWidth(next);
  }, []);

  const onResizePointerUp = useCallback(
    (event) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      endDrag();
    },
    [endDrag]
  );

  const onResizeDoubleClick = useCallback(() => {
    const next = clampSidebarWidth(DEFAULT_SIDEBAR_PX);
    setSidebarWidth(next);
    saveSidebarWidth(next);
  }, []);

  return (
    <div
      className={`admin-shell${dragging ? " is-resizing" : ""}`}
      style={{ "--sidebar-w": `${sidebarWidth}px` }}
    >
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
          <NavLink to="/teams" className={navClass}>
            Teams
          </NavLink>
          <NavLink to="/feed" className={navClass}>
            Feed
          </NavLink>
          <NavLink to="/watches" className={navClass}>
            Watches
          </NavLink>
        </nav>
        <div className="sidebar-footer">
          <p className="user-email">
            {user?.actor || "session"}
            {user?.tip ? ` · tip ${String(user.tip).slice(0, 8)}` : ""}
            {skillVersion ? ` · skill ${skillVersion}` : ""}
          </p>
          <button type="button" className="btn btn-ghost" onClick={() => logout()}>
            Sign out
          </button>
        </div>
        <div
          className="sidebar-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuemin={MIN_SIDEBAR_PX}
          aria-valuemax={MAX_SIDEBAR_PX}
          aria-valuenow={sidebarWidth}
          tabIndex={0}
          onPointerDown={onResizePointerDown}
          onPointerMove={onResizePointerMove}
          onPointerUp={onResizePointerUp}
          onPointerCancel={onResizePointerUp}
          onDoubleClick={onResizeDoubleClick}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 32 : 16;
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              setSidebarWidth((w) => {
                const next = clampSidebarWidth(w - step);
                saveSidebarWidth(next);
                return next;
              });
            } else if (event.key === "ArrowRight") {
              event.preventDefault();
              setSidebarWidth((w) => {
                const next = clampSidebarWidth(w + step);
                saveSidebarWidth(next);
                return next;
              });
            } else if (event.key === "Home") {
              event.preventDefault();
              const next = clampSidebarWidth(MIN_SIDEBAR_PX);
              setSidebarWidth(next);
              saveSidebarWidth(next);
            } else if (event.key === "End") {
              event.preventDefault();
              const next = clampSidebarWidth(MAX_SIDEBAR_PX);
              setSidebarWidth(next);
              saveSidebarWidth(next);
            }
          }}
        />
      </aside>
      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}
