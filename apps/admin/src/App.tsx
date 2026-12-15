import './app.css';
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AdminGate } from './AdminGate';
import { InventoryPage } from './inventory/InventoryPage';
import { LivePage } from './live/LivePage';
import { PrefetchPage } from './prefetch/PrefetchPage';

const SECTION_LINK = 'rounded-control px-3 py-2 text-sm font-medium';
const SHELL_MOUNT_PATH = '/admin';

const SECTIONS = [
  { path: 'live', label: 'Live sales' },
  { path: 'inventory', label: 'Inventory' },
  { path: 'prefetch', label: 'Prefetch performance' },
] as const;

// Relative links resolve against the current URL, so a click would append a segment each time.
// Absolute links need the mount point: /admin inside the shell, the root when run standalone.
function useSectionBase(): string {
  const { pathname } = useLocation();
  const mounted = pathname === SHELL_MOUNT_PATH || pathname.startsWith(`${SHELL_MOUNT_PATH}/`);
  return mounted ? SHELL_MOUNT_PATH : '';
}

// Mounted at /admin/* in the shell; standalone it sits at the root of its own port.
export default function AdminApp() {
  const base = useSectionBase();

  return (
    <AdminGate>
      <nav aria-label="Admin sections" className="mb-6 flex gap-2">
        {SECTIONS.map((section) => (
          <NavLink
            key={section.path}
            to={`${base}/${section.path}`}
            className={({ isActive }) =>
              `${SECTION_LINK} ${isActive ? 'bg-ink text-canvas' : 'text-ink'}`
            }
          >
            {section.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to="live" replace />} />
        <Route path="live" element={<LivePage />} />
        <Route path="inventory" element={<InventoryPage />} />
        <Route path="prefetch" element={<PrefetchPage />} />
      </Routes>
    </AdminGate>
  );
}
