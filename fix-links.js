const fs = require('fs');

let content = fs.readFileSync('full-server.js', 'utf8');

// Find the sidebar with javascript:navigate and replace with normal href
const badSidebar = `<li><a href="javascript:navigate('/dashboard')" class="nav-link" data-page="/dashboard">📊 Ringkasan</a></li>
        <li><a href="javascript:navigate('/kalender')" class="nav-link" data-page="/kalender">📅 Kalender Konten</a></li>
        <li><a href="javascript:navigate('/dashboard/generate')" class="nav-link" data-page="/dashboard/generate">✨ AI Generate</a></li>
        <li><a href="javascript:navigate('/dashboard/riset')" class="nav-link" data-page="/dashboard/riset">🔍 Riset TikTok</a></li>
        <li><a href="javascript:navigate('/dashboard/scripts')" class="nav-link" data-page="/dashboard/scripts">📝 Bank Script</a></li>
        <li><a href="javascript:navigate('/dashboard/pesan-cep')" class="nav-link" data-page="/dashboard/pesan-cep">💬 Pesan & CEP</a></li>
        <li><a href="javascript:navigate('/dashboard/produk')" class="nav-link" data-page="/dashboard/produk">🏷️ Produk & Brand</a></li>
        <li><a href="javascript:navigate('/dashboard/referensi')" class="nav-link" data-page="/dashboard/referensi">📚 Referensi</a></li>
        <li><a href="javascript:navigate('/dashboard/analitik')" class="nav-link" data-page="/dashboard/analitik">📈 Analitik</a></li>
        <li><a href="javascript:navigate('/dashboard/pengaturan')" class="nav-link" data-page="/dashboard/pengaturan">⚙️ Pengaturan</a></li>`;

const goodSidebar = `<li><a href="/dashboard">📊 Ringkasan</a></li>
        <li><a href="/kalender">📅 Kalender Konten</a></li>
        <li><a href="/dashboard/generate">✨ AI Generate</a></li>
        <li><a href="/dashboard/riset">🔍 Riset TikTok</a></li>
        <li><a href="/dashboard/scripts">📝 Bank Script</a></li>
        <li><a href="/dashboard/pesan-cep">💬 Pesan & CEP</a></li>
        <li><a href="/dashboard/produk">🏷️ Produk & Brand</a></li>
        <li><a href="/dashboard/referensi">📚 Referensi</a></li>
        <li><a href="/dashboard/analitik">📈 Analitik</a></li>
        <li><a href="/dashboard/pengaturan">⚙️ Pengaturan</a></li>`;

content = content.replace(badSidebar, goodSidebar);

// Remove the bad navigation script
const badScript = `
    <script>
      function navigate(page) {
        window.location.href = page;
      }
      
      // Update active menu item
      function updateActive() {
        const current = window.location.pathname;
        document.querySelectorAll('.nav-link').forEach(link => {
          const href = link.getAttribute('data-page');
          if (current === href || (current === '/' && href === '/dashboard')) {
            link.classList.add('active');
          } else {
            link.classList.remove('active');
          }
        });
      }
      
      updateActive();
    </script>`;

content = content.replace(badScript, '');

fs.writeFileSync('full-server.js', content);
console.log('✓ Links fixed - now using regular href');
