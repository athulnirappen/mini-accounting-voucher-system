import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { MENU } from '../app/menu.js';
import { useSession } from '../app/useSession.js';
import { Icon, Logo } from '../components/icons.jsx';
import { Toaster } from '../components/Toaster.jsx';
import { visibleMenu } from '../lib/permissions.js';
import { logout } from '../lib/session.js';
import { BranchSwitcher } from './BranchSwitcher.jsx';

const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

function Menu({ onNavigate }) {
  const { permissions } = useSession();
  const link = ({ isActive }) =>
    `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
      isActive
        ? 'bg-white/10 font-medium text-white'
        : 'text-slate-400 hover:bg-white/5 hover:text-slate-100'
    }`;
  const item = (c) => (
    <NavLink key={c.to} to={c.to} end className={link} onClick={onNavigate}>
      {({ isActive }) => (
        <>
          <Icon
            name={c.icon}
            className={`h-[18px] w-[18px] ${isActive ? 'text-teal-300' : 'text-slate-500 group-hover:text-slate-300'}`}
          />
          {c.label}
        </>
      )}
    </NavLink>
  );
  return (
    <nav aria-label="Main" className="space-y-6">
      {visibleMenu(MENU, permissions).map((entry) =>
        entry.children ? (
          <div key={entry.label}>
            <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              {entry.label}
            </p>
            <div className="space-y-0.5">{entry.children.map(item)}</div>
          </div>
        ) : (
          item(entry)
        ),
      )}
    </nav>
  );
}

// Dark sidebar (brand, menu, who is signed in) + a light top bar with the branch switcher.
// The sidebar is w-60: the voucher form's fixed Save bar starts at lg:left-60 to match.
export function AppLayout() {
  const { user, company, activeBranch } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const close = () => setMenuOpen(false);

  return (
    <div className="min-h-screen lg:pl-60">
      {menuOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" aria-hidden onClick={close} />
      )}
      <aside
        className={`${
          // closed on small screens: off-screen and invisible, so Tab cannot reach its links
          menuOpen ? 'visible translate-x-0' : 'invisible -translate-x-full'
        } fixed inset-y-0 left-0 z-30 flex w-60 flex-col bg-slate-900 transition-[transform,visibility] duration-200 lg:visible lg:translate-x-0`}
      >
        <div className="flex h-14 shrink-0 items-center gap-3 border-b border-white/10 px-4">
          <Logo className="h-8 w-8" />
          <div className="min-w-0">
            <p className="text-sm font-semibold leading-tight text-white">Mini Accounting</p>
            <p className="truncate text-xs text-slate-400">{company?.name}</p>
          </div>
          <button
            type="button"
            className="ml-auto rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Close menu"
            onClick={close}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-5 [scrollbar-color:#334155_transparent] [scrollbar-width:thin]">
          <Menu onNavigate={close} />
        </div>
        <div className="flex shrink-0 items-center gap-3 border-t border-white/10 p-4">
          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-600 text-sm font-semibold text-white">
            {initials(user?.name)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-white">{user?.name}</p>
            <p className="truncate text-xs text-slate-400">
              {activeBranch?.role} · {activeBranch?.code}
            </p>
          </div>
          <button
            type="button"
            onClick={() => logout()}
            className="rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
            aria-label="Log out"
            title="Log out"
          >
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur md:px-8">
        <button
          type="button"
          className="-ml-1 rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(true)}
        >
          <Icon name="menu" />
        </button>
        <span className="flex items-center gap-2 lg:hidden">
          <Logo className="h-7 w-7" />
          <span className="hidden text-sm font-semibold text-slate-900 sm:inline">
            Mini Accounting
          </span>
        </span>
        <div className="ml-auto flex min-w-0 items-center gap-3">
          <BranchSwitcher />
        </div>
      </header>

      <main className="mx-auto min-w-0 max-w-7xl p-4 md:p-8">
        <Outlet />
      </main>
      <Toaster />
    </div>
  );
}
