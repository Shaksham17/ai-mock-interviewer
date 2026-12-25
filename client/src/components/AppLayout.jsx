import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  AudioLines,
  BookOpenCheck,
  ChevronRight,
  LayoutDashboard,
  Mic2,
  Settings2,
} from "lucide-react";
import { apiUrl } from "../api/client.js";

const navigation = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/setup", label: "New interview", icon: Mic2 },
  { to: "/history", label: "Interview history", icon: BookOpenCheck },
  { to: "/settings", label: "Settings", icon: Settings2 },
];

const pageTitles = [
  { match: /^\/$/, title: "Dashboard" },
  { match: /^\/setup$/, title: "New interview" },
  { match: /^\/history$/, title: "Interview history" },
  { match: /^\/settings$/, title: "Settings" },
  { match: /^\/interview\//, title: "Interview room" },
  { match: /^\/report\//, title: "Performance report" },
];

function useApiHealth() {
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    const controller = new AbortController();
    fetch(apiUrl("/api/health"), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`API responded with status ${response.status}`);
        }
        setStatus("online");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setStatus("offline");
      });

    return () => controller.abort();
  }, []);

  return status;
}

function ApiStatus() {
  const status = useApiHealth();
  const label = {
    loading: "Connecting",
    online: "API connected",
    offline: "API unavailable",
  }[status];

  return (
    <div className={`api-badge api-${status}`} role="status">
      <span className="api-indicator" />
      <span>{label}</span>
    </div>
  );
}

export default function AppLayout() {
  const location = useLocation();
  const title =
    pageTitles.find(({ match }) => match.test(location.pathname))?.title ??
    "Workspace";

  return (
    <div className="app-shell flex min-h-screen">
      <aside className="sidebar flex flex-col">
        <NavLink className="brand" to="/" aria-label="Interviewly dashboard">
          <span className="brand-mark"><AudioLines size={18} /></span>
          <span className="brand-name">interviewly</span>
          <span className="brand-version">BETA</span>
        </NavLink>

        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              aria-label={label}
              className={({ isActive }) =>
                `nav-link flex items-center gap-3${isActive ? " nav-link-active" : ""}`
              }
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{label}</span>
              {to === "/setup" && <span className="nav-link-plus">+</span>}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-prompt">
            <div className="sidebar-prompt-icon"><AudioLines size={15} /></div>
            <div>
              <strong>One conversation at a time.</strong>
              <p>Make space to practice. Progress follows.</p>
            </div>
          </div>
          <div className="sidebar-profile">
            <div className="profile-avatar">AM</div>
            <div className="profile-details">
              <strong>Alex Morgan</strong>
              <span>Personal workspace</span>
            </div>
            <ChevronRight className="profile-chevron" size={15} />
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <ApiStatus />
            <div className="profile-avatar topbar-avatar" aria-label="Alex Morgan">
              AM
            </div>
          </div>
        </header>
        <div className="page-wrap">
          <Outlet />
          <footer className="page-footer">
            <span>Interviewly <span className="footer-muted">· Practice with purpose</span></span>
          </footer>
        </div>
      </main>
    </div>
  );
}
