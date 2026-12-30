export default function RingkasanPage() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Stats Cards */}
        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-tofu">
          <div className="text-sm text-gray-600">Total Konten</div>
          <div className="text-3xl font-bold text-gray-900 mt-2">0</div>
          <div className="text-xs text-gray-500 mt-2">Bulan ini</div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-mofu">
          <div className="text-sm text-gray-600">Dalam Plan</div>
          <div className="text-3xl font-bold text-gray-900 mt-2">0</div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-bofu">
          <div className="text-sm text-gray-600">Disetujui</div>
          <div className="text-3xl font-bold text-gray-900 mt-2">0</div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow border-l-4 border-indigo-500">
          <div className="text-sm text-gray-600">Menunggu Review</div>
          <div className="text-3xl font-bold text-gray-900 mt-2">0</div>
        </div>
      </div>

      {/* Charts & Content Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Distribusi Funnel</h3>
          <div className="text-center py-8 text-gray-500">Data tidak tersedia</div>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">Distribusi Produk</h3>
          <div className="text-center py-8 text-gray-500">Data tidak tersedia</div>
        </div>
      </div>

      {/* Calendar & Activity */}
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Konten Mendatang</h3>
        <div className="text-center py-12 text-gray-500">Belum ada konten yang dijadwalkan</div>
      </div>

      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">Riwayat Aktivitas</h3>
        <div className="text-center py-12 text-gray-500">Belum ada aktivitas</div>
      </div>
    </div>
  );
}
