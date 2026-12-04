import { useEffect } from "react";
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  useNavigate,
  useLocation,
} from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import Settings from "./pages/Settings";
import MobileConnect from "./pages/MobileConnect";
import WebUI from "./pages/WebUI";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  LogOut,
  Film,
  LayoutDashboard,
  Smartphone,
  Settings as SettingsIcon,
} from "lucide-react";

const queryClient = new QueryClient();

function Layout() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    // Otomatis arahkan ke Web UI jika diakses dari jaringan LAN (bukan localhost)
    if (
      window.location.hostname !== "localhost" &&
      window.location.hostname !== "127.0.0.1" &&
      location.pathname === "/"
    ) {
      navigate("/web", { replace: true });
    }
  }, [location, navigate]);

  const handleExit = () => {
    if ((window as any).require) {
      const { ipcRenderer } = (window as any).require("electron");
      ipcRenderer.send("quit-app");
    } else {
      alert("This feature is only available in the Desktop App.");
    }
  };

  const links = [
    { to: "/web", label: "Library", icon: Film },
    { to: "/", label: "Dashboard", icon: LayoutDashboard },
    { to: "/mobile", label: "Connect", icon: Smartphone },
    { to: "/settings", label: "Settings", icon: SettingsIcon },
  ];
  const isActive = (to: string) => location.pathname === to;
  const isWeb = location.pathname === "/web";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-gray-900 text-white md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-gray-700 bg-gray-800 md:flex">
        <div className="flex items-center space-x-3 border-b border-gray-700 p-4 text-xl font-bold">
          <img
            src="/petek.jpg"
            alt="Logo"
            className="h-8 w-8 rounded-full border border-gray-600 object-cover"
          />
          <span>LocalStream</span>
        </div>
        <nav className="flex flex-1 flex-col space-y-2 p-4">
          {links.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={`flex items-center gap-3 rounded px-3 py-2 hover:bg-gray-700 ${isActive(to) ? "bg-gray-700 font-semibold" : ""}`}
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto border-t border-gray-700 p-4">
          <button
            onClick={handleExit}
            className="flex w-full items-center rounded px-3 py-2 text-red-400 transition-colors hover:bg-gray-700 hover:text-red-300"
          >
            <LogOut className="mr-2" size={18} />
            <span>Exit App</span>
          </button>
        </div>
      </aside>

      <main className={`flex-1 overflow-auto ${isWeb ? "p-0" : "p-4 md:p-8"}`}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/mobile" element={<MobileConnect />} />
          <Route path="/web" element={<WebUI />} />
        </Routes>
      </main>

      {/* Mobile bottom tab bar */}
      <nav className="flex shrink-0 border-t border-gray-700 bg-gray-800 pb-[env(safe-area-inset-bottom)] md:hidden">
        {links.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] ${isActive(to) ? "text-blue-400" : "text-gray-400"}`}
          >
            <Icon size={22} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Layout />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
