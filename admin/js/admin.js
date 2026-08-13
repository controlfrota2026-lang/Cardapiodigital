/**
 * CARTOON LANCHES — Painel Administrativo
 */

document.addEventListener('DOMContentLoaded', function () {

  // ── Toggle Sidebar (mobile) ──
  const toggleBtn = document.getElementById('btnToggleSidebar');
  const sidebar   = document.getElementById('sidebar');
  const overlay   = document.getElementById('sidebarOverlay');

  if (toggleBtn && sidebar) {
    toggleBtn.addEventListener('click', function () {
      sidebar.classList.toggle('open');
      if (overlay) overlay.classList.toggle('show');
    });
  }

  if (overlay) {
    overlay.addEventListener('click', function () {
      sidebar.classList.remove('open');
      overlay.classList.remove('show');
    });
  }

  // ── Marcar nav-item ativo ──
  const currentPath = window.location.pathname.split('/').pop();
  document.querySelectorAll('.nav-item').forEach(function (item) {
    const href = item.getAttribute('href');
    if (href && href === currentPath) {
      item.classList.add('active');
    }
  });
});
