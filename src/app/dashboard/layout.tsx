'use client';

import { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Menu, LogOut } from 'lucide-react';

const MENU_ITEMS = [
  { id: 'ringkasan', label: 'Ringkasan', icon: '📊' },
  { id: 'kalender', label: 'Kalender Konten', icon: '📅' },
  { id: 'generate', label: 'AI Generate Content', icon: '✨' },
  { id: 'riset', label: 'Riset TikTok', icon: '🔍' },
  { id: 'scripts', label: 'Bank Script', icon: '📝' },
  { id: 'pesan-cep', label: 'Bank Pesan & CEP', icon: '💬' },
  { id: 'produk', label: 'Produk & Brand', icon: '🏷️' },
  { id: 'referensi', label: 'Bank Referensi', icon: '📚' },
  { id: 'analitik', label: 'Analitik', icon: '📈' },
  { id: 'pengaturan', label: 'Pengaturan', icon: '⚙️' },
];

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  };

  return (
    <div className="flex h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 shadow-sm">
        <div className="p-6">
          <h1 className="text-2xl font-bold text-indigo-600">ALEX</h1>
          <p className="text-xs text-gray-500 mt-1">AI Content Manager</p>
        </div>

        <nav className="mt-8">
          {MENU_ITEMS.map((item) => (
            <Link
              key={item.id}
              href={`/dashboard/${item.id}`}
              className="block px-6 py-3 text-sm hover:bg-indigo-50 border-l-4 border-transparent hover:border-indigo-500 transition text-gray-700 hover:text-indigo-600"
            >
              <span className="mr-3">{item.icon}</span>
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-6 border-t bg-white w-64">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition"
          >
            <LogOut size={16} /> Keluar
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-auto">
        {/* Top Navigation */}
        <div className="bg-white border-b border-gray-200 shadow-sm">
          <div className="px-8 py-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">Dashboard</h2>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">User</span>
            </div>
          </div>
        </div>

        {/* Page Content */}
        <div className="p-8">{children}</div>
      </main>
    </div>
  );
}
