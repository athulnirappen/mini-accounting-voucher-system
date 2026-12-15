import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { MENU } from '../app/menu.js';
import { useSession } from '../app/useSession.js';
import { Toaster } from '../components/Toaster.jsx';
import { Button } from '../components/ui.jsx';
import { visibleMenu } from '../lib/permissions.js';
import { logout } from '../lib/session.js';
import { BranchSwitcher } from './BranchSwitcher.jsx';

function Menu({ onNavigate }) {
  const { permissions } = useSession();
  const link = ({ isActive }) =>
    `block rounded-md px-3 py-1.5 text-sm ${
      isActive ? 'bg-teal-50 font-medium text-teal-800' : 'text-slate-600 hover:bg-slate-100'
    }`;
  return (
    <nav aria-label="Main" className="space-y-5">
      {visibleMenu(MENU, permissions).map((item) =>
        item.children ? (
          <div key={item.label}>
            <p className="mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {item.label}
            </p>
            <div className="space-y-0.5">
              {item.children.map((c) => (
                <NavLink key={c.to} to={c.to} end className={link} onClick={onNavigate}>
                  {c.label}
                </NavLink>
              ))}
            </div>
          </div>
        ) : (
          <NavLink key={item.to} to={item.to} end className={link} onClick={onNavigate}>
            {item.label}
          </NavLink>
        ),
      )}
    </nav>
  );
}

export function AppLayout() {
  const { user, company } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <button
          type="button"
          className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
            <path d="M3 5h14v2H3zM3 9h14v2H3zM3 13h14v2H3z" />
          </svg>
        </button>
        <span className="font-semibold text-slate-900">{company?.name ?? 'Mini Accounting'}</span>
        <div className="ml-auto flex items-center gap-3">
          <BranchSwitcher />
          <span className="hidden text-sm text-slate-600 md:inline">{user?.name}</span>
          <Button variant="ghost" onClick={() => logout()}>
            Log out
          </Button>
        </div>
      </header>

      <div className="flex">
        <aside
          className={`${
            menuOpen ? 'block' : 'hidden'
          } fixed inset-y-14 left-0 z-10 w-60 overflow-y-auto border-r border-slate-200 bg-white p-4 lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-3.5rem)]`}
        >
          <Menu onNavigate={() => setMenuOpen(false)} />
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  );
}
