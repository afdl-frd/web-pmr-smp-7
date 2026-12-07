document.addEventListener('DOMContentLoaded', () => {
  const dynamicAuthContainer = document.getElementById('dynamicAuthContainer');
  const pendingPanel = document.getElementById('pendingPanel');
  const appNavbar = document.getElementById('appNavbar');
  const btnLogout = document.getElementById('btnLogout');
  const changePhotoInput = document.getElementById('changePhotoInput');

  const btnHamburger = document.getElementById('btnHamburger');
  const navMenuDrawer = document.getElementById('navMenuDrawer');
  const navLinks = document.querySelectorAll('.nav-link');
  const pageSections = document.querySelectorAll('.page-section');

  if (btnHamburger && navMenuDrawer) {
    btnHamburger.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = navMenuDrawer.classList.toggle('open');
      btnHamburger.classList.toggle('open', isOpen);
      btnHamburger.setAttribute('aria-expanded', String(isOpen));
    });

    navMenuDrawer.querySelectorAll('.nav-link').forEach((item) => {
      item.addEventListener('click', () => {
        navMenuDrawer.classList.remove('open');
        btnHamburger.classList.remove('open');
        btnHamburger.setAttribute('aria-expanded', 'false');
      });
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('#appNavbar')) {
        navMenuDrawer.classList.remove('open');
        btnHamburger.classList.remove('open');
        btnHamburger.setAttribute('aria-expanded', 'false');
      }
    });
  }

  let currentUser = null;
  let publicDocsCache = [];
  let publicBooksCache = [];
  let selectedBookCategory = 'ALL';
  let cachedActiveMembers = [];
  let selectedPublicAngkatan = 'ALL';

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isSafeHttpUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch (e) {
      return false;
    }
  }

  function formatArticleParagraphs(text) {
    const lines = String(text || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
    if (!lines.length) return '<p>Tidak ada deskripsi tambahan.</p>';
    return lines.map(p => `<p style="margin:0 0 16px; line-height:1.8; font-size:15.5px; color:#1f2937;">${escapeHtml(p)}</p>`).join('');
  }

  // --- MODAL ARTIKEL DOKUMENTASI LAYAR PENUH ---
  window.openDocArticleFullscreen = function(index) {
    const doc = publicDocsCache[index];
    if (!doc) return;

    const existing = document.getElementById('fullscreenDocArticleModal');
    if (existing) existing.remove();

    const catBadge = doc.category === 'lomba' ? '🏆 Dokumentasi Lomba' : '📸 Dokumentasi Kegiatan';
    const modal = document.createElement('div');
    modal.id = 'fullscreenDocArticleModal';
    modal.style.cssText = 'position:fixed; inset:0; width:100vw; height:100vh; background:#ffffff; z-index:10020; overflow-y:auto; overscroll-behavior:contain; display:flex; flex-direction:column;';

    modal.innerHTML = `
      <div style="position:sticky; top:0; z-index:10; background:rgba(255,255,255,0.95); backdrop-filter:blur(8px); border-bottom:1.5px solid #e5e7eb; padding:14px 20px; display:flex; align-items:center; justify-content:space-between; gap:12px;">
        <span style="font-size:12px; font-weight:800; color:#dc2626; background:#fee2e2; padding:5px 12px; border-radius:999px;">${catBadge}</span>
        <button type="button" id="closeFullscreenDocBtn" style="background:#111827; color:#ffffff; border:none; padding:8px 16px; border-radius:999px; font-size:13px; font-weight:700; cursor:pointer;">✕ Tutup Artikel</button>
      </div>
      <article style="width:100%; max-width:820px; margin:0 auto; padding:24px 20px 64px; box-sizing:border-box;">
        <div style="font-size:13px; font-weight:700; color:#6b7280; margin-bottom:8px;">📅 ${escapeHtml(doc.date || '-')} • SIAMO PMR SMP Negeri 7 Pontianak</div>
        <h1 style="font-size:clamp(22px, 4vw, 32px); font-weight:800; color:#111827; line-height:1.25; margin:0 0 20px;">${escapeHtml(doc.title || 'Dokumentasi Kegiatan')}</h1>
        ${doc.img ? `
          <figure style="margin:0 0 24px;">
            <img src="${escapeHtml(doc.img)}" alt="${escapeHtml(doc.title)}" style="width:100%; max-height:480px; object-fit:cover; border-radius:16px; border:1px solid #e5e7eb; box-shadow:0 8px 24px rgba(0,0,0,0.08);">
          </figure>
        ` : ''}
        <div style="border-top:1px solid #e5e7eb; padding-top:20px;">
          ${formatArticleParagraphs(doc.desc)}
        </div>
      </article>
    `;

    document.body.appendChild(modal);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const closeModal = () => {
      document.body.style.overflow = prevOverflow;
      modal.remove();
      document.removeEventListener('keydown', escHandler);
    };

    const escHandler = (ev) => {
      if (ev.key === 'Escape') closeModal();
    };

    document.getElementById('closeFullscreenDocBtn').onclick = closeModal;
    document.addEventListener('keydown', escHandler);
  };

  // --- MANAJEMEN SESI, LOGIN, & HALAMAN PENDING ---
  function showLoginModal() {
    if (typeof AuthSession !== 'undefined' && AuthSession.clearSession) {
      AuthSession.clearSession();
    }
    currentUser = null;
    pendingPanel?.classList.add('hidden');
    appNavbar?.classList.add('hidden');
    pageSections.forEach(s => s.classList.add('hidden'));

    if (dynamicAuthContainer) {
      if (typeof AuthPopup !== 'undefined' && AuthPopup.renderAuthModal) {
        dynamicAuthContainer.innerHTML = AuthPopup.renderAuthModal();
      } else {
        dynamicAuthContainer.innerHTML = `
          <div class="auth-modal-overlay">
            <div class="auth-modal-card">
              <div class="brand-header">
                <h1>SIAMO PMR</h1>
                <p>SMP Negeri 7 Pontianak</p>
              </div>
              <form id="modalFormMasuk" class="form-section">
                <div class="input-group"><label>Email Anggota</label><input type="email" id="modalLoginEmail" placeholder="nama@email.com" required></div>
                <div class="input-group"><label>Password</label><input type="password" id="modalLoginPassword" placeholder="••••••••" required></div>
                <button type="submit" id="btnSubmitMasuk" class="btn-primary">Masuk ke Portal</button>
              </form>
            </div>
          </div>
        `;
      }
      initAuthListeners();
    }
  }

  function showPendingPanel(user) {
    currentUser = user;
    if (typeof AuthSession !== 'undefined' && AuthSession.saveUser) {
      AuthSession.saveUser(currentUser);
    }
    if (dynamicAuthContainer) dynamicAuthContainer.innerHTML = '';
    appNavbar?.classList.add('hidden');
    pageSections.forEach(s => s.classList.add('hidden'));
    pendingPanel?.classList.remove('hidden');

    if (window.history && window.history.pushState) {
      window.history.pushState({ view: 'pending' }, '');
    }
  }

  function enterApprovedPortal(user) {
    currentUser = user;
    if (typeof AuthSession !== 'undefined' && AuthSession.saveUser) {
      AuthSession.saveUser(currentUser);
    }
    if (dynamicAuthContainer) dynamicAuthContainer.innerHTML = '';
    pendingPanel?.classList.add('hidden');
    appNavbar?.classList.remove('hidden');
    pageSections.forEach(s => s.classList.add('hidden'));
    document.getElementById('pageHome')?.classList.remove('hidden');
    loadPublicData();
    renderUserData();
    checkNotifications();
  }

  // Listener tombol kembali di dalam halaman Pending (mendukung berbagai atribut tombol)
  if (pendingPanel) {
    pendingPanel.addEventListener('click', (e) => {
      const backTrigger = e.target.closest(
        '#btnBackToLogin, #btnPendingBack, [data-action="back-login"], .btn-back-login, button, a'
      );
      if (!backTrigger) return;
      const label = (backTrigger.textContent || '').trim().toLowerCase();
      if (
        backTrigger.matches('#btnBackToLogin, #btnPendingBack, [data-action="back-login"], .btn-back-login') ||
        label.includes('kembali') ||
        label.includes('login') ||
        label.includes('keluar')
      ) {
        e.preventDefault();
        showLoginModal();
      }
    });
  }

  window.addEventListener('popstate', () => {
    if (pendingPanel && !pendingPanel.classList.contains('hidden')) {
      showLoginModal();
    }
  });

  const savedUser = (typeof AuthSession !== 'undefined' && AuthSession.getUser) ? AuthSession.getUser() : null;

  if (savedUser && savedUser.email) {
    currentUser = savedUser;
    const st = String(currentUser.status || currentUser.statusAcc || 'PENDING').trim().toUpperCase();
    if (st === 'APPROVED') {
      enterApprovedPortal(currentUser);
      refreshCurrentUserFromServer();
    } else if (st === 'REJECTED') {
      showLoginModal();
    } else {
      showPendingPanel(currentUser);
      refreshCurrentUserFromServer();
    }
  } else {
    showLoginModal();
  }

  async function refreshCurrentUserFromServer() {
    if (!currentUser || !currentUser.email) return;
    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getAllMembers&t=${Date.now()}`);
      const members = await res.json();
      const freshUser = Array.isArray(members)
        ? members.find(m => m.email && String(m.email).trim().toLowerCase() === String(currentUser.email).trim().toLowerCase())
        : null;

      if (freshUser) {
        const prevStatus = String(currentUser.status || 'PENDING').trim().toUpperCase();
        const nextStatus = String(freshUser.status || 'PENDING').trim().toUpperCase();
        currentUser = freshUser;

        if (typeof AuthSession !== 'undefined' && AuthSession.saveUser) {
          AuthSession.saveUser(currentUser);
        }

        if (nextStatus === 'APPROVED') {
          if (prevStatus !== 'APPROVED' || (pendingPanel && !pendingPanel.classList.contains('hidden'))) {
            enterApprovedPortal(currentUser);
          } else {
            renderUserData();
          }
        } else if (nextStatus === 'REJECTED') {
          alert('Maaf, pendaftaran akun Anda ditolak oleh admin.');
          showLoginModal();
        } else {
          renderUserData();
        }
      }
    } catch (e) {}
  }

  function initAuthListeners() {
    const formMasuk = document.getElementById('modalFormMasuk');
    const formDaftar = document.getElementById('modalFormDaftar');

    if (formMasuk) {
      formMasuk.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitMasuk');
        submitBtn.disabled = true;
        submitBtn.innerText = 'Memeriksa...';

        const reqEmail = document.getElementById('modalLoginEmail').value.trim().toLowerCase();
        const reqPass = document.getElementById('modalLoginPassword').value.trim();

        try {
          const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getAllMembers&t=${Date.now()}`);
          const members = await res.json();
          const user = Array.isArray(members)
            ? members.find(m => m.email && String(m.email).trim().toLowerCase() === reqEmail && String(m.password).trim() === reqPass)
            : null;

          if (user) {
            const status = String(user.status || 'PENDING').trim().toUpperCase();
            if (status === 'APPROVED') {
              enterApprovedPortal(user);
            } else if (status === 'REJECTED') {
              alert('Maaf, pendaftaran akun Anda ditolak oleh admin.');
              showLoginModal();
            } else {
              showPendingPanel(user);
            }
          } else {
            alert('Email atau Password salah!');
          }
        } catch (err) {
          alert('Kesalahan jaringan: ' + err);
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = 'Masuk ke Portal';
          }
        }
      });
    }

    if (formDaftar) {
      formDaftar.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = document.getElementById('btnSubmitDaftar');
        submitBtn.disabled = true;
        submitBtn.innerText = 'Mengirim...';

        const noOrtu = document.getElementById('regNoOrtu').value.trim();
        if (noOrtu.length <= 10 || isNaN(noOrtu)) {
          alert('Nomor ortu harus diisi dengan benar (minimal 11 digit angka)!');
          submitBtn.disabled = false;
          submitBtn.innerText = 'Daftar Akun Sekarang';
          return;
        }

        const nik = document.getElementById('regNik').value.trim().replace(/\D/g, '');
        if (nik.length !== 16 || isNaN(nik)) {
          alert('NIK harus 16 digit angka!');
          submitBtn.disabled = false;
          submitBtn.innerText = 'Daftar Akun Sekarang';
          return;
        }

        const fileInput = document.getElementById('regFoto');
        let fotoBase64 = '';
        if (fileInput && fileInput.files[0]) {
          fotoBase64 = await compressImage(fileInput.files[0], 200, 0.5);
        }

        const payload = {
          action: 'register',
          nama: document.getElementById('regNama').value.trim(),
          email: document.getElementById('regEmail').value.trim().toLowerCase(),
          password: document.getElementById('regPassword').value.trim(),
          nik: nik,
          tempatLahir: document.getElementById('regTempatLahir').value.trim().toUpperCase(),
          tglLahir: document.getElementById('regTglLahir').value,
          kelas: document.getElementById('regKelas').value,
          subKelas: document.getElementById('regSubKelas').value,
          sekolah: document.getElementById('regSekolah').value,
          tingkatan: document.getElementById('regTingkatan').value,
          namaOrtu: document.getElementById('regNamaOrtu').value.trim(),
          noOrtu: noOrtu,
          angkatan: document.getElementById('regAngkatan').value.trim(),
          jabatan: 'Anggota',
          foto: fotoBase64
        };

        try {
          const res = await fetch(CONFIG.APPS_SCRIPT_URL, { method: 'POST', body: JSON.stringify(payload) });
          const data = await res.json();
          if (data.status === 'success') {
            showPendingPanel({ ...payload, status: 'PENDING' });
          } else {
            alert(data.message || 'Pendaftaran gagal.');
          }
        } catch (err) {
          alert('Gagal daftar: ' + err);
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = 'Daftar Akun Sekarang';
          }
        }
      });
    }
  }

  // --- NAVIGASI HALAMAN ---
  navLinks.forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = link.getAttribute('data-target');
      if (!targetId) return;

      navLinks.forEach(n => n.classList.remove('active'));
      pageSections.forEach(s => s.classList.add('hidden'));

      link.classList.add('active');
      const targetSec = document.getElementById(targetId);
      if (targetSec) targetSec.classList.remove('hidden');

      if (targetId === 'pageMembers') loadActiveMembers();
      else if (targetId === 'pageRank') loadLeaderboards();
      else if (targetId === 'pageActivities') loadPublicActivities();
      else if (targetId === 'pageBooks') loadPublicBooks();
      else if (targetId === 'pageHome' || targetId === 'pageDocs') loadPublicData();
      else if (targetId === 'pageProfile') {
        renderUserData();
        refreshCurrentUserFromServer();
      }
    });
  });

  // --- KEGIATAN ---
  function renderActivitiesList(acts) {
    const container = document.getElementById('publicActivitiesContainer');
    if (!container) return;

    const list = Array.isArray(acts) ? acts.filter(a => a && (a.title || a.date || a.desc)) : [];
    if (!list.length) {
      container.innerHTML = '<p class="text-center">Belum ada jadwal kegiatan.</p>';
      return;
    }

    const userBatch = currentUser ? String(currentUser.angkatan || '').trim() : '';

    container.innerHTML = list.map(a => {
      const parts = a.participants ? String(a.participants).split(',').map(s => s.trim()).filter(Boolean) : [];
      const isRegistered = currentUser && parts.includes(currentUser.nama);
      const quotaNum = parseInt(a.quota) || 0;
      const isFull = quotaNum > 0 && parts.length >= quotaNum;

      const targetBatch = String(a.targetBatch || 'BEBAS').trim() || 'BEBAS';
      const batchQuota = parseInt(a.batchQuota) || 0;
      const isFreeBatch = targetBatch.toUpperCase() === 'BEBAS';
      const batchMatch = isFreeBatch || !userBatch || targetBatch.toLowerCase() === userBatch.toLowerCase();
      const batchFull = !isFreeBatch && batchQuota > 0 && parts.length >= batchQuota;

      const targetText = isFreeBatch
        ? `Bebas (Semua Angkatan)${batchQuota > 0 ? ` • Butuh ${batchQuota} orang` : ''}`
        : `Angkatan ${escapeHtml(targetBatch)} • Butuh ${batchQuota > 0 ? batchQuota + ' orang' : 'bebas'}`;

      let actionButtonHtml = '';
      if (isRegistered) {
        actionButtonHtml = '<span class="badge-active">✅ Anda Sudah Terdaftar</span>';
      } else if (!batchMatch) {
        actionButtonHtml = `<button class="btn-secondary" disabled>Khusus Angkatan ${escapeHtml(targetBatch)}</button>`;
      } else if (isFull || batchFull) {
        actionButtonHtml = '<button class="btn-secondary" disabled>Kuota Sudah Penuh</button>';
      } else {
        actionButtonHtml = `<button id="btnAct_${escapeHtml(a.id)}" onclick="registerActivity('${escapeHtml(a.id)}')" class="btn-primary">Daftar Kegiatan</button>`;
      }

      return `
        <div class="activity-card">
          <h4>${escapeHtml(a.title || '-')}</h4>
          <p><strong>📅 Tanggal:</strong> ${escapeHtml(a.date || '-')}</p>
          <p><strong>🎯 Angkatan & Kebutuhan:</strong> ${targetText}</p>
          <p><strong>📝 Deskripsi:</strong> ${escapeHtml(a.desc || '-')}</p>
          ${a.type === 'biasa' ? '<span class="badge-code">ℹ️ Pemberitahuan Umum</span>' : `
            <p><strong>👥 Kuota Terdaftar:</strong> ${parts.length} / ${quotaNum} Peserta</p>
            <div style="margin-top:15px;">
              ${actionButtonHtml}
            </div>
          `}
        </div>
      `;
    }).join('');
  }

  // --- DOKUMENTASI KEGIATAN ---
  function renderDocCardsHtml(items) {
    return items.map(d => {
      const idx = publicDocsCache.indexOf(d);
      const rawDesc = String(d.desc || '');
      const excerpt = rawDesc.length > 135 ? rawDesc.slice(0, 135) + '...' : rawDesc;
      return `
        <div class="doc-card" onclick="openDocArticleFullscreen(${idx})" style="cursor:pointer; transition:transform 0.16s ease;">
          <img src="${escapeHtml(d.img)}" alt="${escapeHtml(d.title)}" class="doc-img">
          <div class="doc-body">
            <span class="doc-date">📅 ${escapeHtml(d.date)}</span>
            <h4>${escapeHtml(d.title)}</h4>
            <p>${escapeHtml(excerpt)}</p>
            <button type="button" onclick="event.stopPropagation(); openDocArticleFullscreen(${idx})" class="btn-primary" style="margin-top:10px; padding:8px 14px; font-size:12px;">📖 Baca Artikel Lengkap</button>
          </div>
        </div>
      `;
    }).join('');
  }

  async function loadPublicData() {
    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getPublicData&t=${Date.now()}`);
      const data = await res.json();

      if (data && data.status !== 'error') {
        if (data.hero) {
          const hTitle = document.getElementById('homeHeroTitle');
          const hDesc = document.getElementById('homeHeroDesc');
          if (hTitle) hTitle.innerText = data.hero.title || 'MEMUAT...';
          if (hDesc) hDesc.innerText = data.hero.desc || 'MEMUAT...';
        }
        if (data.schedule) {
          const sTime = document.getElementById('scheduleTimeText');
          const sLoc = document.getElementById('scheduleLocText');
          if (sTime) sTime.innerText = data.schedule.time || 'MEMUAT...';
          if (sLoc) sLoc.innerText = data.schedule.loc || 'MEMUAT...';
        }
        if (data.stats) {
          const stTotal = document.getElementById('statTotalMembers');
          const stBatch = document.getElementById('statCurrentBatch');
          if (stTotal) stTotal.innerText = data.stats.totalMembers || 'MEMUAT...';
          if (stBatch) stBatch.innerText = data.stats.currentBatch || 'MEMUAT...';
        }
        if (data.contacts) {
          const contBox = document.getElementById('homeContactsContainer');
          if (contBox) {
            contBox.innerHTML = data.contacts.length ? data.contacts.map(c => `
              <div class="contact-card">
                <div class="contact-info" style="width:100%;">
                  <h4>${escapeHtml(c.nama)}</h4><p>${escapeHtml(c.jabatan)}</p>
                  <a href="https://wa.me/${escapeHtml(c.wa)}" target="_blank" rel="noopener noreferrer" class="btn-wa">💬 Chat WA</a>
                </div>
              </div>
            `).join('') : '<p class="text-center">Belum ada kontak pengurus.</p>';
          }
        }
        if (data.activities) {
          renderActivitiesList(data.activities);
        }
        if (data.docs) {
          publicDocsCache = Array.isArray(data.docs) ? [...data.docs].reverse() : [];
          const docLombaCont = document.getElementById('docLombaContainer');
          const docUmumCont = document.getElementById('docUmumContainer');
          const lombaItems = publicDocsCache.filter(d => d.category === 'lomba');
          const umumItems = publicDocsCache.filter(d => d.category !== 'lomba');

          if (docLombaCont) {
            docLombaCont.innerHTML = lombaItems.length
              ? renderDocCardsHtml(lombaItems)
              : '<p class="text-center">Belum ada dokumentasi lomba.</p>';
          }
          if (docUmumCont) {
            docUmumCont.innerHTML = umumItems.length
              ? renderDocCardsHtml(umumItems)
              : '<p class="text-center">Belum ada dokumentasi umum.</p>';
          }
        }
        if (data.links) {
          const quizLink = document.querySelector('#pageQuiz a');
          const gameLink = document.querySelector('#pageGame a');
          if (quizLink && data.links.quiz) quizLink.href = data.links.quiz;
          if (gameLink && data.links.game) gameLink.href = data.links.game;
        }
      }
    } catch (err) {
      console.error('Error loadPublicData:', err);
    }
  }

  // --- ANGGOTA AKTIF ---
  async function loadActiveMembers() {
    const grid = document.getElementById('membersGridContainer');
    if (!grid) return;
    grid.innerHTML = '<p class="text-center">Memuat daftar anggota...</p>';

    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getAllMembers&t=${Date.now()}`);
      const members = await res.json();
      cachedActiveMembers = Array.isArray(members)
        ? members.filter(m => String(m.status).trim().toUpperCase() === 'APPROVED')
        : [];

      renderPublicAngkatanFilter();
      renderMembersGrid();
    } catch (err) {
      grid.innerHTML = '<p class="text-center" style="color:red;">Gagal memuat anggota.</p>';
    }
  }

  function renderPublicAngkatanFilter() {
    const filterContainer = document.getElementById('publicAngkatanFilterContainer');
    if (!filterContainer) return;

    const batches = [...new Set(cachedActiveMembers.map(m => String(m.angkatan || '').trim()).filter(Boolean))].sort();
    if (!batches.length) {
      filterContainer.innerHTML = '';
      return;
    }

    filterContainer.innerHTML = `
      <button type="button" class="tab-btn ${selectedPublicAngkatan === 'ALL' ? 'active' : ''}" onclick="filterPublicMembersByAngkatan('ALL')" style="padding:6px 14px; font-size:12px;">
        Semua Angkatan (${cachedActiveMembers.length})
      </button>
      ${batches.map(b => {
        const count = cachedActiveMembers.filter(m => String(m.angkatan || '').trim() === b).length;
        const safeArg = b.replace(/'/g, "\\'");
        return `
          <button type="button" class="tab-btn ${selectedPublicAngkatan === b ? 'active' : ''}" onclick="filterPublicMembersByAngkatan('${safeArg}')" style="padding:6px 14px; font-size:12px;">
            Angkatan ${escapeHtml(b)} (${count})
          </button>
        `;
      }).join('')}
    `;
  }

  window.filterPublicMembersByAngkatan = function(angkatan) {
    selectedPublicAngkatan = angkatan;
    renderPublicAngkatanFilter();
    renderMembersGrid();
  };

  function renderMembersGrid() {
    const grid = document.getElementById('membersGridContainer');
    if (!grid) return;

    const list = selectedPublicAngkatan === 'ALL'
      ? cachedActiveMembers
      : cachedActiveMembers.filter(m => String(m.angkatan || '').trim() === selectedPublicAngkatan);

    if (!list.length) {
      grid.innerHTML = '<p class="text-center">Belum ada anggota aktif.</p>';
      return;
    }

    grid.innerHTML = list.map(m => {
      const kelasStr = m.kelas ? `Kelas ${escapeHtml(m.kelas)}${escapeHtml(m.subKelas || '')}` : '';
      const angkatanStr = m.angkatan ? `Angkatan ${escapeHtml(m.angkatan)}` : '';
      return `
        <div class="member-card">
          <img src="${escapeHtml(m.foto || 'https://via.placeholder.com/70')}" alt="${escapeHtml(m.nama)}" class="member-avatar zoomable" onclick="openZoomImage(this.src)">
          <h4>${escapeHtml(m.nama)}</h4>
          <p>${escapeHtml(m.jabatan || 'Anggota')} • ${escapeHtml(m.tingkatan || 'Mula')}</p>
          ${kelasStr ? `<p style="font-size:12px; font-weight:700; color:#3730a3; margin:2px 0;">${kelasStr}${angkatanStr ? ` • ${angkatanStr}` : ''}</p>` : ''}
          <span style="font-size: 11px; color: #16a34a; font-weight: 700;">${escapeHtml(m.sekolah)}</span>
        </div>
      `;
    }).join('');
  }

  // --- PERINGKAT / LEADERBOARD ---
  window.switchRankTab = function(type) {
    ['btnRankQuiz', 'btnRankGame', 'btnRankLatihan'].forEach(id => document.getElementById(id)?.classList.remove('active'));
    ['rankQuizContainer', 'rankGameContainer', 'rankLatihanContainer'].forEach(id => document.getElementById(id)?.classList.add('hidden'));

    if (type === 'quiz') {
      document.getElementById('btnRankQuiz')?.classList.add('active');
      document.getElementById('rankQuizContainer')?.classList.remove('hidden');
    } else if (type === 'game') {
      document.getElementById('btnRankGame')?.classList.add('active');
      document.getElementById('rankGameContainer')?.classList.remove('hidden');
    } else {
      document.getElementById('btnRankLatihan')?.classList.add('active');
      document.getElementById('rankLatihanContainer')?.classList.remove('hidden');
    }
  };

  async function loadLeaderboards() {
    const contQuiz = document.getElementById('rankQuizContainer');
    const contGame = document.getElementById('rankGameContainer');
    const contLatihan = document.getElementById('rankLatihanContainer');

    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getAllMembers&t=${Date.now()}`);
      const members = await res.json();
      const users = Array.isArray(members)
        ? members.filter(m => String(m.status).trim().toUpperCase() === 'APPROVED')
        : [];

      if (!users.length) {
        if (contQuiz) contQuiz.innerHTML = '<p class="text-center">Belum ada data peringkat.</p>';
        return;
      }

      if (contQuiz) {
        const sortedQuiz = [...users].sort((a, b) => (parseInt(b.skorKuis) || 0) - (parseInt(a.skorKuis) || 0));
        contQuiz.innerHTML = sortedQuiz.map((u, i) => `
          <div class="rank-item">
            <div class="rank-left"><div class="rank-badge">${i + 1}</div><div class="rank-user-info"><h4>${escapeHtml(u.nama)}</h4><p>${escapeHtml(u.sekolah)}</p></div></div>
            <div class="rank-score">${parseInt(u.skorKuis) || 0} POIN</div>
          </div>
        `).join('');
      }

      if (contGame) {
        const sortedGame = [...users].sort((a, b) => (parseInt(b.skorGame) || 0) - (parseInt(a.skorGame) || 0));
        contGame.innerHTML = sortedGame.map((u, i) => `
          <div class="rank-item">
            <div class="rank-left"><div class="rank-badge">${i + 1}</div><div class="rank-user-info"><h4>${escapeHtml(u.nama)}</h4><p>${escapeHtml(u.sekolah)}</p></div></div>
            <div class="rank-score">${parseInt(u.skorGame) || 0} POIN</div>
          </div>
        `).join('');
      }

      if (contLatihan) {
        const sortedPoin = [...users].map(u => ({
          ...u,
          totalPoin: ((parseInt(u.hadir) || 0) * 10) + (parseInt(u.skorLain) || 0)
        })).sort((a, b) => b.totalPoin - a.totalPoin);

        contLatihan.innerHTML = sortedPoin.map((u, i) => `
          <div class="rank-item">
            <div class="rank-left"><div class="rank-badge">${i + 1}</div><div class="rank-user-info"><h4>${escapeHtml(u.nama)}</h4><p>${parseInt(u.hadir) || 0} Hadir • ${escapeHtml(u.sekolah)}</p></div></div>
            <div class="rank-score">${u.totalPoin} POIN</div>
          </div>
        `).join('');
      }
    } catch (err) {
      if (contQuiz) contQuiz.innerHTML = '<p class="text-center" style="color:red;">Gagal memuat peringkat.</p>';
    }
  }

  async function loadPublicActivities() {
    const container = document.getElementById('publicActivitiesContainer');
    if (!container) return;
    container.innerHTML = '<p class="text-center">Memuat kegiatan...</p>';

    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getActivities&t=${Date.now()}`);
      const acts = await res.json();
      renderActivitiesList(acts);
    } catch (err) {
      container.innerHTML = '<p class="text-center" style="color:red;">Gagal memuat kegiatan.</p>';
    }
  }

  window.registerActivity = async function(activityId) {
    if (!currentUser) return;
    const btn = document.getElementById(`btnAct_${activityId}`);
    if (btn) {
      btn.disabled = true;
      btn.innerText = 'Mendaftarkan...';
    }

    try {
      const res = await fetch(CONFIG.APPS_SCRIPT_URL, {
        method: 'POST',
        body: JSON.stringify({
          action: 'registerActivity',
          activityId,
          memberName: currentUser.nama,
          memberBatch: currentUser.angkatan || ''
        })
      });
      const data = await res.json();
      alert(data.message);
      loadPublicActivities();
    } catch (err) {
      alert('Gagal mendaftar: ' + err);
      if (btn) {
        btn.disabled = false;
        btn.innerText = 'Daftar Kegiatan';
      }
    }
  };

  // --- MODUL BUKU PMR ---
  function renderBookCategoryTabs() {
    const container = document.getElementById('publicBooksContainer');
    if (!container || !container.parentNode) return;

    let filterBar = document.getElementById('publicBookCategoryFilter');
    if (!filterBar) {
      filterBar = document.createElement('div');
      filterBar.id = 'publicBookCategoryFilter';
      filterBar.style.cssText = 'display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-bottom:16px;';
      container.parentNode.insertBefore(filterBar, container);
    }

    const categories = [...new Set(
      publicBooksCache.map(b => String(b.category || 'Umum').trim()).filter(Boolean)
    )];

    if (categories.length <= 1) {
      filterBar.innerHTML = '';
      return;
    }

    filterBar.innerHTML = `
      <button type="button" class="tab-btn ${selectedBookCategory === 'ALL' ? 'active' : ''}" onclick="filterPublicBooks('ALL')" style="padding:6px 14px; font-size:12px;">
        Semua (${publicBooksCache.length})
      </button>
      ${categories.map(cat => {
        const count = publicBooksCache.filter(b => String(b.category || 'Umum').trim() === cat).length;
        const safeCatArg = String(cat).replace(/'/g, "\\'");
        return `
          <button type="button" class="tab-btn ${selectedBookCategory === cat ? 'active' : ''}" onclick="filterPublicBooks('${safeCatArg}')" style="padding:6px 14px; font-size:12px;">
            ${escapeHtml(cat)} (${count})
          </button>
        `;
      }).join('')}
    `;
  }

  window.filterPublicBooks = function(category) {
    selectedBookCategory = category;
    renderBookCategoryTabs();
    renderPublicBooksCards();
  };

  function renderPublicBooksCards() {
    const container = document.getElementById('publicBooksContainer');
    if (!container) return;

    const list = selectedBookCategory === 'ALL'
      ? publicBooksCache
      : publicBooksCache.filter(b => String(b.category || 'Umum').trim() === selectedBookCategory);

    if (!list.length) {
      container.innerHTML = '<p class="text-center">Belum ada modul buku pada kategori ini.</p>';
      return;
    }

    container.innerHTML = list.map(b => {
      const safeUrl = isSafeHttpUrl(b.url) ? escapeHtml(b.url.trim()) : '';
      const actionHtml = safeUrl
        ? `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary" style="display:inline-block; margin-top:10px; text-decoration:none; padding:10px 18px; font-size:13px;">📥 Buka / Unduh PDF</a>`
        : '<span class="badge-secondary" style="display:inline-block; margin-top:10px; font-size:12px;">Link belum tersedia</span>';

      return `
        <div class="book-card">
          <h4>📖 ${escapeHtml(b.title || 'Modul PMR')}</h4>
          <p>Kategori: <strong>${escapeHtml(b.category || 'Umum')}</strong></p>
          ${actionHtml}
        </div>
      `;
    }).join('');
  }

  async function loadPublicBooks() {
    const container = document.getElementById('publicBooksContainer');
    if (!container) return;
    container.innerHTML = '<p class="text-center">Memuat buku PMR...</p>';

    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getBooks&t=${Date.now()}`);
      const books = await res.json();
      publicBooksCache = Array.isArray(books) ? books.filter(b => b && (b.title || b.url)) : [];
      selectedBookCategory = 'ALL';

      if (!publicBooksCache.length) {
        const filterBar = document.getElementById('publicBookCategoryFilter');
        if (filterBar) filterBar.innerHTML = '';
        container.innerHTML = '<p class="text-center">Belum ada modul buku.</p>';
        return;
      }

      renderBookCategoryTabs();
      renderPublicBooksCards();
    } catch (err) {
      container.innerHTML = '<p class="text-center" style="color:red;">Gagal memuat buku.</p>';
    }
  }

  window.switchDocTab = function(type) {
    const btnLomba = document.getElementById('btnDocLomba');
    const btnUmum = document.getElementById('btnDocUmum');
    const contLomba = document.getElementById('docLombaContainer');
    const contUmum = document.getElementById('docUmumContainer');

    if (type === 'lomba') {
      btnLomba?.classList.add('active');
      btnUmum?.classList.remove('active');
      contLomba?.classList.remove('hidden');
      contUmum?.classList.add('hidden');
    } else {
      btnUmum?.classList.add('active');
      btnLomba?.classList.remove('active');
      contUmum?.classList.remove('hidden');
      contLomba?.classList.add('hidden');
    }
  };

  // --- PROFIL & KARTU ANGGOTA ---
  function renderUserData() {
    if (!currentUser) return;
    document.getElementById('userGreeting').innerText = currentUser.nama;
    const photo = currentUser.foto || 'https://via.placeholder.com/90';
    document.getElementById('profileAvatar').src = photo;
    document.getElementById('navUserAvatar').src = photo;
    document.getElementById('cardAvatar').src = photo;

    const kelasFull = currentUser.kelas ? `Kelas ${currentUser.kelas}${currentUser.subKelas || ''}` : '-';
    document.getElementById('userCodeBadge').innerText = `Kode PMR: PMR-${currentUser.id}`;
    document.getElementById('userBadgeTingkatan').innerText = `Tingkatan: ${currentUser.tingkatan || 'Mula'} • ${kelasFull}`;
    document.getElementById('userJabatanDisplay').innerText = currentUser.jabatan || 'Anggota';

    const hadir = parseInt(currentUser.hadir) || 0;
    const skorLain = parseInt(currentUser.skorLain) || 0;
    document.getElementById('userTotalSkor').innerText = (hadir * 10) + skorLain;

    document.getElementById('cardNama').innerText = currentUser.nama;
    document.getElementById('cardKode').innerText = `PMR-${currentUser.id}`;
    document.getElementById('cardJabatan').innerText = `${currentUser.jabatan || 'Anggota'} (${kelasFull})`;
    document.getElementById('cardTingkatBadge').innerText = (currentUser.tingkatan || 'MULA').toUpperCase();
    document.getElementById('cardSekolah').innerText = currentUser.sekolah;

    document.getElementById('attHadir').innerText = hadir;
    document.getElementById('attIzin').innerText = currentUser.izin || 0;
    document.getElementById('attAlpha').innerText = currentUser.alpha || 0;

    document.getElementById('userInfoDisplay').innerHTML = `
      <p><strong>NIK:</strong> ${escapeHtml(currentUser.nik)}</p>
      <p><strong>Email:</strong> ${escapeHtml(currentUser.email)}</p>
      <p><strong>Kelas:</strong> ${escapeHtml(kelasFull)}</p>
      <p><strong>Angkatan:</strong> ${escapeHtml(currentUser.angkatan || '-')}</p>
      <p><strong>Sekolah:</strong> ${escapeHtml(currentUser.sekolah)}</p>
      <p><strong>Nama Orang Tua:</strong> ${escapeHtml(currentUser.namaOrtu || '-')}</p>
      <p><strong>No HP Ortu:</strong> ${escapeHtml(currentUser.noOrtu || '-')}</p>
    `;
  }

  if (changePhotoInput) {
    changePhotoInput.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file || !currentUser) return;

      const labelBtn = document.querySelector('label[for="changePhotoInput"]');
      if (labelBtn) labelBtn.style.pointerEvents = 'none';

      try {
        const base64 = await compressImage(file, 200, 0.5);
        const res = await fetch(CONFIG.APPS_SCRIPT_URL, {
          method: 'POST',
          body: JSON.stringify({
            action: 'updateMemberProfile',
            id: currentUser.id,
            email: currentUser.email,
            foto: base64
          })
        });
        const data = await res.json();

        if (data.status === 'success') {
          currentUser.foto = base64;
          if (typeof AuthSession !== 'undefined' && AuthSession.saveUser) {
            AuthSession.saveUser(currentUser);
          } else if (typeof AuthSession !== 'undefined' && AuthSession.updatePhoto) {
            AuthSession.updatePhoto(base64);
          }
          renderUserData();
          alert('Foto profil berhasil disimpan!');
        } else {
          alert(data.message || 'Gagal menyimpan foto profil.');
        }
      } catch (err) {
        alert('Kesalahan jaringan saat menyimpan foto: ' + err);
      } finally {
        changePhotoInput.value = '';
        if (labelBtn) labelBtn.style.pointerEvents = '';
      }
    });
  }

  async function checkNotifications() {
    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getActivities&t=${Date.now()}`);
      const acts = await res.json();
      const notifCount = document.getElementById('notifCount');
      const notifBell = document.getElementById('notifBellBtn');
      if (Array.isArray(acts) && acts.length > 0 && notifCount) {
        notifCount.classList.remove('hidden');
        notifCount.innerText = acts.length;
      }
      if (notifBell) {
        notifBell.onclick = () => document.querySelector('[data-target="pageActivities"]')?.click();
      }
    } catch (e) {}
  }

  window.openZoomImage = function(src) {
    if (!src) return;
    document.getElementById('zoomedImg').src = src;
    document.getElementById('imageZoomModal').classList.remove('hidden');
  };
  window.closeZoomImage = function() {
    document.getElementById('imageZoomModal').classList.add('hidden');
  };

  window.downloadIdCard = function() {
    const card = document.getElementById('pmrIdCard');
    if (!card || !currentUser) return;
    html2canvas(card, { scale: 2, useCORS: true }).then(canvas => {
      const link = document.createElement('a');
      link.download = `Kartu-PMR-${currentUser.nama.replace(/\s+/g, '-')}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    });
  };

  if (btnLogout) {
    btnLogout.addEventListener('click', () => {
      showLoginModal();
    });
  }

  function compressImage(file, maxW, quality) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = e => {
        const img = new Image();
        img.src = e.target.result;
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let w = img.width;
          let h = img.height;
          if (w > maxW) {
            h = Math.round((h * maxW) / w);
            w = maxW;
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
      };
    });
  }
});