document.addEventListener('DOMContentLoaded', () => {
  const menuItems = document.querySelectorAll('.menu-item');
  const panels = document.querySelectorAll('.admin-panel');

  menuItems.forEach(item => {
    item.addEventListener('click', () => {
      menuItems.forEach(i => i.classList.remove('active'));
      panels.forEach(p => p.classList.add('hidden'));
      item.classList.add('active');
      document.getElementById(item.getAttribute('data-target')).classList.remove('hidden');
    });
  });

  let allMembersData = [];
  let contactsListData = [];
  let adminActivitiesCache = [];
  let adminDocsCache = [];
  let adminBooksCache = [];
  let selectedSchool = 'ALL';
  let selectedAngkatan = 'ALL';
  let selectedKelas = 'ALL';

  function setButtonLoading(btn, isLoading, loadingText = 'Memproses...') {
    if (!btn) return;
    if (isLoading) {
      if (!btn.dataset.originalHtml) {
        btn.dataset.originalHtml = btn.innerHTML;
      }
      btn.disabled = true;
      btn.style.opacity = '0.75';
      btn.style.cursor = 'not-allowed';
      btn.innerHTML = `⏳ ${loadingText}`;
    } else {
      btn.disabled = false;
      btn.style.opacity = '';
      btn.style.cursor = 'pointer';
      if (btn.dataset.originalHtml) {
        btn.innerHTML = btn.dataset.originalHtml;
      }
    }
  }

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

  function compressImage(file, maxW = 720, quality = 0.65) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
      reader.onload = e => {
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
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
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function getInitials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'PM';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  async function postApi(payload) {
    const res = await fetch(CONFIG.APPS_SCRIPT_URL, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch (e) {
      throw new Error('Respons server tidak valid: ' + text.slice(0, 120));
    }
  }

  async function fetchAdminData() {
    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getAllMembers&t=${Date.now()}`);
      const data = await res.json();
      allMembersData = Array.isArray(data) ? data : [];
      renderFilterTabs();
      enhanceActivityFormUI();
      loadAdminActivities();
      loadAdminDocs();
      loadAdminBooks();
      loadCurrentHomeConfig();
    } catch (err) {
      console.error('Gagal memuat data admin:', err);
    }
  }

  function enhanceActivityFormUI() {
    const form = document.getElementById('formAddActivity');
    if (!form || document.getElementById('actBatchMode')) return;

    const batchOptions = [...new Set(
      allMembersData.map(m => String(m.angkatan || '').trim()).filter(Boolean)
    )].sort();

    const extraBox = document.createElement('div');
    extraBox.style.cssText = 'display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:10px; margin:10px 0;';
    extraBox.innerHTML = `
      <div>
        <label style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Target Angkatan</label>
        <select id="actBatchMode" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px;">
          <option value="BEBAS">Bebas (Semua Angkatan)</option>
          <option value="CUSTOM">Angkatan Tertentu</option>
        </select>
      </div>
      <div id="actBatchSelectWrap" style="display:none;">
        <label style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Pilih / Ketik Angkatan</label>
        <input type="text" id="actTargetBatchInput" list="actBatchDatalist" placeholder="Contoh: 10 atau Bebas" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; box-sizing:border-box;">
        <datalist id="actBatchDatalist">
          ${batchOptions.map(b => `<option value="${escapeHtml(b)}">Angkatan ${escapeHtml(b)}</option>`).join('')}
        </datalist>
      </div>
      <div>
        <label style="display:block; font-size:12px; font-weight:700; margin-bottom:4px;">Butuh Berapa Orang</label>
        <input type="number" id="actBatchQuota" min="0" value="0" placeholder="0 = bebas/tidak dibatasi" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; box-sizing:border-box;">
      </div>
    `;

    const submitBtn = form.querySelector('button[type="submit"]');
    if (submitBtn) {
      form.insertBefore(extraBox, submitBtn);
    } else {
      form.appendChild(extraBox);
    }

    const modeSelect = document.getElementById('actBatchMode');
    const batchWrap = document.getElementById('actBatchSelectWrap');
    modeSelect.addEventListener('change', () => {
      batchWrap.style.display = modeSelect.value === 'CUSTOM' ? 'block' : 'none';
    });
  }

  async function loadCurrentHomeConfig() {
    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getPublicData&t=${Date.now()}`);
      const data = await res.json();
      if (!data || data.status === 'error') return;

      const hero = data.hero || {};
      const schedule = data.schedule || {};
      const stats = data.stats || {};

      document.getElementById('editHeroTitle').value = hero.title || '';
      document.getElementById('editHeroDesc').value = hero.desc || '';
      document.getElementById('editScheduleTime').value = schedule.time || '';
      document.getElementById('editScheduleLoc').value = schedule.loc || '';
      document.getElementById('editStatTotal').value = stats.totalMembers || '';
      document.getElementById('editStatBatch').value = stats.currentBatch || '';

      contactsListData = Array.isArray(data.contacts)
        ? data.contacts.map(c => ({
            nama: String(c.nama || '').trim(),
            jabatan: String(c.jabatan || '').trim(),
            wa: String(c.wa || '').replace(/\D/g, '')
          })).filter(c => c.nama && c.wa)
        : [];
      renderAdminContacts();
    } catch (err) {
      console.error('Gagal memuat konfigurasi beranda:', err);
    }
  }

  function renderAdminContacts() {
    const listEl = document.getElementById('adminContactsList');
    if (!listEl) return;

    if (!contactsListData.length) {
      listEl.innerHTML = '<p style="font-size:13px; color:#6b7280;">Belum ada kontak pengurus ditambahkan.</p>';
      return;
    }

    listEl.innerHTML = contactsListData.map((c, idx) => {
      const initials = getInitials(c.nama);
      return `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; background:#f9fafb; padding:10px 12px; border-radius:10px; margin-bottom:8px; border:1px solid #e5e7eb;">
          <div style="display:flex; align-items:center; gap:10px; min-width:0;">
            <div style="width:36px; height:36px; border-radius:50%; background:#fee2e2; color:#dc2626; font-weight:800; font-size:12px; display:flex; align-items:center; justify-content:center; flex-shrink:0; border:1.5px solid #fca5a5;">
              ${escapeHtml(initials)}
            </div>
            <div style="min-width:0;">
              <strong style="font-size:13px; display:block;">${escapeHtml(c.nama)}</strong>
              <small style="color:#6b7280;">${escapeHtml(c.jabatan || '-')} • WA: ${escapeHtml(c.wa)}</small>
            </div>
          </div>
          <button type="button" onclick="removeContactItem(${idx})" style="background:#ef4444; color:white; border:none; padding:5px 10px; border-radius:6px; font-size:12px; cursor:pointer; flex-shrink:0;">Hapus</button>
        </div>
      `;
    }).join('');
  }

  window.removeContactItem = function(index) {
    contactsListData.splice(index, 1);
    renderAdminContacts();
  };

  document.getElementById('formAddContact')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nama = document.getElementById('contactName').value.trim();
    const jabatan = document.getElementById('contactRole').value.trim();
    const wa = document.getElementById('contactWa').value.trim().replace(/\D/g, '');

    if (!nama || !wa) return;
    contactsListData.push({ nama, jabatan, wa });
    renderAdminContacts();
    e.target.reset();
  });

  document.getElementById('btnSaveContacts')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    setButtonLoading(btn, true, 'Menyimpan Kontak...');
    try {
      const data = await postApi({ action: 'saveContacts', contacts: contactsListData });
      if (data.status === 'success') {
        AdminPopup.showConfirm({ title: 'Sukses', message: 'Daftar kontak pengurus berhasil disimpan!' });
        await loadCurrentHomeConfig();
      } else {
        AdminPopup.showConfirm({ title: 'Gagal', message: data.message || 'Gagal menyimpan kontak.' });
      }
    } catch (err) {
      AdminPopup.showConfirm({ title: 'Error', message: 'Gagal terhubung ke server: ' + err.message });
    } finally {
      setButtonLoading(btn, false);
    }
  });

  function renderFilterTabs() {
    renderAngkatanTabs();
    renderSchoolTabs();
    renderMemberTables();
  }

  function renderAngkatanTabs() {
    const container = document.getElementById('angkatanTabsContainer');
    if (!container) return;

    if (!allMembersData.length) {
      container.innerHTML = '<p style="font-size:13px; color:#6b7280;">Belum ada data angkatan.</p>';
      return;
    }

    const angkatans = [...new Set(
      allMembersData.map(u => String(u.angkatan || '').trim()).filter(Boolean)
    )].sort();

    let tabsHTML = `
      <button type="button" class="school-tab-btn ${selectedAngkatan === 'ALL' ? 'active' : ''}" onclick="selectAngkatan('ALL')">
        🎓 Semua Angkatan (${allMembersData.length})
      </button>
    `;

    tabsHTML += angkatans.map(ang => {
      const count = allMembersData.filter(u => String(u.angkatan || '').trim() === ang).length;
      const safeArg = ang.replace(/'/g, "\\'");
      return `
        <button type="button" class="school-tab-btn ${ang === selectedAngkatan ? 'active' : ''}" onclick="selectAngkatan('${safeArg}')">
          Angkatan ${escapeHtml(ang)} (${count})
        </button>
      `;
    }).join('');

    container.innerHTML = tabsHTML;
  }

  function renderSchoolTabs() {
    const container = document.getElementById('schoolTabsContainer');
    if (!container) return;

    if (!allMembersData.length) {
      container.innerHTML = '<p style="font-size:13px; color:#6b7280;">Belum ada data pendaftar.</p>';
      return;
    }

    const schools = [...new Set(allMembersData.map(u => String(u.sekolah || 'SMPN 7 Pontianak').trim()))];

    let tabsHTML = `
      <button type="button" class="school-tab-btn ${selectedSchool === 'ALL' ? 'active' : ''}" onclick="selectSchool('ALL')">
        🌐 Semua Sekolah (${allMembersData.length})
      </button>
    `;

    tabsHTML += schools.map(sch => {
      const count = allMembersData.filter(u => String(u.sekolah || 'SMPN 7 Pontianak').trim() === sch).length;
      const safeArg = sch.replace(/'/g, "\\'");
      return `
        <button type="button" class="school-tab-btn ${sch === selectedSchool ? 'active' : ''}" onclick="selectSchool('${safeArg}')">
          🏫 ${escapeHtml(sch)} (${count})
        </button>
      `;
    }).join('');

    container.innerHTML = tabsHTML;
  }

  window.selectAngkatan = function(ang) {
    selectedAngkatan = ang;
    renderFilterTabs();
  };

  window.selectKelasFilter = function(kls) {
    selectedKelas = kls;
    renderMemberTables();
  };

  window.selectSchool = function(sch) {
    selectedSchool = sch;
    document.getElementById('schoolSuggestionsBox')?.classList.add('hidden');
    renderFilterTabs();
  };

  window.handleSearchInput = function() {
    const input = document.getElementById('memberSearchInput');
    const sugBox = document.getElementById('schoolSuggestionsBox');
    const query = input.value.trim().toLowerCase();

    if (query.length > 0 && allMembersData.length > 0) {
      const registeredSchools = [...new Set(allMembersData.map(u => String(u.sekolah || 'SMPN 7 Pontianak').trim()))];
      const matchedSchools = registeredSchools.filter(s => s.toLowerCase().includes(query));

      if (matchedSchools.length > 0) {
        sugBox.innerHTML = `
          <div style="padding: 6px 12px; font-size: 11px; font-weight: 700; color: #6b7280; background: #f3f4f6;">Saran Sekolah Terdaftar:</div>
          ${matchedSchools.map(sch => {
            const safeArg = sch.replace(/'/g, "\\'");
            return `<div class="suggestion-item" onclick="applySchoolSuggestion('${safeArg}')">🏫 <strong>${escapeHtml(sch)}</strong></div>`;
          }).join('')}
        `;
        sugBox.classList.remove('hidden');
      } else {
        sugBox.classList.add('hidden');
      }
    } else {
      sugBox.classList.add('hidden');
    }
    renderMemberTables();
  };

  window.applySchoolSuggestion = function(schoolName) {
    const input = document.getElementById('memberSearchInput');
    const sugBox = document.getElementById('schoolSuggestionsBox');
    selectedSchool = schoolName;
    input.value = '';
    sugBox.classList.add('hidden');
    renderFilterTabs();
  };

  window.resetSearchFilter = function() {
    document.getElementById('memberSearchInput').value = '';
    document.getElementById('schoolSuggestionsBox').classList.add('hidden');
    const kelasSelect = document.getElementById('adminFilterKelasSelect');
    if (kelasSelect) kelasSelect.value = 'ALL';
    selectedSchool = 'ALL';
    selectedAngkatan = 'ALL';
    selectedKelas = 'ALL';
    renderFilterTabs();
  };

  function renderMemberTables() {
    const searchVal = document.getElementById('memberSearchInput').value.trim().toLowerCase();
    const pendingTbody = document.getElementById('pendingMembersTableBody');
    const approvedTbody = document.getElementById('approvedMembersTableBody');

    const filtered = allMembersData.filter(u => {
      const userSchool = String(u.sekolah || 'SMPN 7 Pontianak').trim();
      const userAngkatan = String(u.angkatan || '').trim();
      const userKelas = String(u.kelas || '').trim();
      const userKelasFull = `${userKelas}${String(u.subKelas || '').trim()}`.toLowerCase();
      const userName = String(u.nama || '').toLowerCase();
      const userNik = String(u.nik || '').toLowerCase();

      const matchSchoolTab = (selectedSchool === 'ALL') || (userSchool === selectedSchool);
      const matchAngkatanTab = (selectedAngkatan === 'ALL') || (userAngkatan === selectedAngkatan);
      const matchKelasFilter = (selectedKelas === 'ALL') || (userKelas === selectedKelas);
      const matchSearch = !searchVal
        || userName.includes(searchVal)
        || userNik.includes(searchVal)
        || userSchool.toLowerCase().includes(searchVal)
        || userKelasFull.includes(searchVal)
        || userAngkatan.toLowerCase().includes(searchVal);

      return matchSchoolTab && matchAngkatanTab && matchKelasFilter && matchSearch;
    });

    const pending = filtered.filter(u => !u.status || String(u.status).trim().toUpperCase() === 'PENDING');
    const approved = filtered.filter(u => String(u.status).trim().toUpperCase() === 'APPROVED');

    pendingTbody.innerHTML = pending.length ? pending.map(u => {
      const kelasBadge = u.kelas ? `Kelas ${escapeHtml(u.kelas)}${escapeHtml(u.subKelas || '')}` : '-';
      return `
        <tr>
          <td><img src="${escapeHtml(u.foto || 'https://via.placeholder.com/40')}" class="admin-avatar-img" onclick="openZoomImage(this.src)"></td>
          <td><strong>${escapeHtml(u.nama)}</strong><br><small>NIK: ${escapeHtml(u.nik)}</small><br><small>Ortu: ${escapeHtml(u.namaOrtu || '-')} (${escapeHtml(u.noOrtu || '-')})</small></td>
          <td><span class="badge-pill-info">${kelasBadge}</span><br><small>Angkatan: <strong>${escapeHtml(u.angkatan || '-')}</strong></small></td>
          <td>${escapeHtml(u.sekolah)}<br><strong>${escapeHtml(u.tingkatan || 'Mula')}</strong></td>
          <td>
            <button type="button" onclick="openMemberPopup('${escapeHtml(u.id)}')" class="btn-primary-admin" style="padding:6px 12px; font-size:12px;">⚙️ Atur / Verifikasi</button>
            <button type="button" onclick="deleteMember('${escapeHtml(u.id)}', this)" style="background:#ef4444; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; margin-left:4px;">Hapus</button>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="5" style="text-align:center; padding:12px;">Tidak ada data pending.</td></tr>`;

    approvedTbody.innerHTML = approved.length ? approved.map(u => {
      const totalPoin = ((parseInt(u.hadir) || 0) * 10) + (parseInt(u.skorLain) || 0);
      const kelasBadge = u.kelas ? `Kelas ${escapeHtml(u.kelas)}${escapeHtml(u.subKelas || '')}` : '-';
      return `
        <tr>
          <td><img src="${escapeHtml(u.foto || 'https://via.placeholder.com/40')}" class="admin-avatar-img" onclick="openZoomImage(this.src)"></td>
          <td><strong>${escapeHtml(u.nama)}</strong><br><small>NIK: ${escapeHtml(u.nik)}</small><br><small>${escapeHtml(u.sekolah)}</small></td>
          <td><span class="badge-pill-info">${kelasBadge}</span><br><small>Angkatan: <strong>${escapeHtml(u.angkatan || '-')}</strong></small></td>
          <td><span class="badge-pill-info">${escapeHtml(u.jabatan || 'Anggota')}</span><br><small>Tingkat: <strong>${escapeHtml(u.tingkatan || 'Mula')}</strong></small></td>
          <td>H: <strong>${escapeHtml(u.hadir || 0)}</strong> | I: <strong>${escapeHtml(u.izin || 0)}</strong> | A: <strong>${escapeHtml(u.alpha || 0)}</strong><br><small style="color:#15803d; font-weight:700;">Total Skor: ${totalPoin} PTS</small></td>
          <td>
            <button type="button" onclick="openMemberPopup('${escapeHtml(u.id)}')" class="btn-primary-admin" style="padding:6px 12px; font-size:12px;">✏️ Edit Data</button>
            <button type="button" onclick="deleteMember('${escapeHtml(u.id)}', this)" style="background:#ef4444; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; margin-left:4px;">Hapus</button>
          </td>
        </tr>
      `;
    }).join('') : `<tr><td colspan="6" style="text-align:center; padding:12px;">Tidak ada data anggota aktif.</td></tr>`;
  }

  window.openMemberPopup = function(id) {
    const member = allMembersData.find(m => String(m.id) === String(id));
    if (!member) return;

    AdminPopup.openMemberEditor(member, async (updatedData) => {
      const saveBtn = document.querySelector('.admin-popup-save, .popup-save-btn, [data-action="save-member"]');
      setButtonLoading(saveBtn, true, 'Menyimpan...');
      try {
        const result = await postApi({ action: 'updateMemberDetails', ...updatedData });
        if (result.status === 'success') {
          const idx = allMembersData.findIndex(m => String(m.id) === String(updatedData.id));
          if (idx !== -1) {
            allMembersData[idx] = { ...allMembersData[idx], ...updatedData };
          }
          renderFilterTabs();
          AdminPopup.showConfirm({ title: 'Berhasil', message: 'Perubahan data anggota telah tersimpan!' });
          await fetchAdminData();
        } else {
          AdminPopup.showConfirm({ title: 'Gagal', message: result.message || 'Gagal menyimpan ke server.' });
        }
      } catch (err) {
        AdminPopup.showConfirm({ title: 'Error Jaringan', message: 'Gagal terhubung ke server: ' + err.message });
      } finally {
        setButtonLoading(saveBtn, false);
      }
    });
  };

  window.deleteMember = function(id, btnEl) {
    AdminPopup.showConfirm({
      title: 'Konfirmasi Hapus',
      message: 'Yakin ingin menghapus permanen akun anggota ini?',
      isConfirm: true,
      onConfirm: async () => {
        setButtonLoading(btnEl, true, 'Menghapus...');
        try {
          const res = await postApi({ action: 'deleteMember', id });
          if (res.status === 'success') {
            await fetchAdminData();
          } else {
            AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal menghapus anggota.' });
          }
        } catch (err) {
          AdminPopup.showConfirm({ title: 'Error', message: err.message });
        } finally {
          setButtonLoading(btnEl, false);
        }
      }
    });
  };

  window.openZoomImage = function(src) {
    if (!src) return;
    document.getElementById('zoomedImg').src = src;
    document.getElementById('imageZoomModal').classList.remove('hidden');
  };
  window.closeZoomImage = function() {
    document.getElementById('imageZoomModal').classList.add('hidden');
  };

  // --- KELOLA KEGIATAN ---
  document.getElementById('formAddActivity')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const title = document.getElementById('actTitle').value.trim();
    const date = document.getElementById('actDate').value.trim();
    const quota = document.getElementById('actQuota').value;
    const type = document.getElementById('actType').value;
    const desc = document.getElementById('actDesc').value.trim();

    const modeVal = document.getElementById('actBatchMode')?.value || 'BEBAS';
    const customBatchVal = document.getElementById('actTargetBatchInput')?.value.trim() || '';
    const targetBatch = modeVal === 'BEBAS' ? 'BEBAS' : (customBatchVal || 'BEBAS');
    const batchQuota = document.getElementById('actBatchQuota')?.value ?? 0;

    setButtonLoading(btn, true, 'Menambah...');
    try {
      const res = await postApi({
        action: 'addActivity',
        title,
        date,
        quota,
        type,
        desc,
        targetBatch,
        batchQuota
      });
      if (res.status === 'success') {
        AdminPopup.showConfirm({ title: 'Sukses', message: 'Kegiatan berhasil ditambahkan!' });
        await loadAdminActivities();
        e.target.reset();
        const wrap = document.getElementById('actBatchSelectWrap');
        if (wrap) wrap.style.display = 'none';
      } else {
        AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal menambah kegiatan.' });
      }
    } catch (err) {
      AdminPopup.showConfirm({ title: 'Error', message: err.message });
    } finally {
      setButtonLoading(btn, false);
    }
  });

  async function loadAdminActivities() {
    const list = document.getElementById('adminActivitiesList');
    if (!list) return;
    list.innerHTML = '<p style="font-size:13px; color:#6b7280;">Memuat daftar kegiatan...</p>';

    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getActivities&t=${Date.now()}`);
      const acts = await res.json();
      adminActivitiesCache = Array.isArray(acts) ? acts : [];

      if (!adminActivitiesCache.length) {
        list.innerHTML = '<p style="font-size:13px; color:#6b7280;">Belum ada kegiatan.</p>';
        return;
      }

      list.innerHTML = adminActivitiesCache.map(a => {
        const partsCount = a.participants
          ? String(a.participants).split(',').map(s => s.trim()).filter(Boolean).length
          : 0;
        const targetBatch = String(a.targetBatch || 'BEBAS').trim() || 'BEBAS';
        const batchQuota = Number(a.batchQuota) || 0;
        const isFreeBatch = targetBatch.toUpperCase() === 'BEBAS';
        const batchInfo = isFreeBatch
          ? (batchQuota > 0 ? `Angkatan: Bebas • Butuh ${batchQuota} orang` : 'Angkatan: Bebas')
          : `Angkatan ${targetBatch} • Butuh ${batchQuota > 0 ? batchQuota + ' orang' : 'bebas'}`;
        const quotaLabel = a.type === 'biasa' ? 'Info Umum' : `${partsCount} / ${a.quota || 0} Peserta`;

        return `
          <div style="background:#f9fafb; padding:12px 14px; border-radius:10px; margin-bottom:10px; border:1px solid #e5e7eb; display:flex; justify-content:space-between; align-items:flex-start; gap:10px; flex-wrap:wrap;">
            <div style="min-width:200px; flex:1;">
              <strong>${escapeHtml(a.title || '-')}</strong>
              <span style="font-size:11px; background:#e0e7ff; color:#3730a3; padding:2px 8px; border-radius:999px; margin-left:6px; font-weight:700;">${escapeHtml(a.type || 'kuota')}</span>
              <span style="font-size:11px; background:#dcfce7; color:#166534; padding:2px 8px; border-radius:999px; margin-left:4px; font-weight:700;">${escapeHtml(batchInfo)}</span>
              <div style="font-size:12px; color:#4b5563; margin-top:4px;">
                📅 ${escapeHtml(a.date || '-')} • 👥 ${escapeHtml(quotaLabel)}
              </div>
              <p style="font-size:12px; color:#6b7280; margin:4px 0 0;">${escapeHtml(a.desc || '')}</p>
              ${a.participants ? `<small style="color:#15803d; display:block; margin-top:4px;">Peserta: ${escapeHtml(a.participants)}</small>` : ''}
            </div>
            <div style="display:flex; gap:6px; flex-shrink:0;">
              <button type="button" onclick="openEditActivityModal('${escapeHtml(a.id)}')" style="background:#2563eb; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; font-weight:600;">✏️ Edit</button>
              <button type="button" onclick="deleteActivity('${escapeHtml(a.id)}', this)" style="background:#ef4444; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; font-weight:600;">🗑️ Hapus</button>
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      list.innerHTML = `<p style="font-size:13px; color:#dc2626;">Gagal memuat kegiatan: ${escapeHtml(err.message)}</p>`;
    }
  }

  window.openEditActivityModal = function(id) {
    const act = adminActivitiesCache.find(item => String(item.id) === String(id));
    if (!act) return;

    const existing = document.getElementById('editActivityQuickModal');
    if (existing) existing.remove();

    const curBatch = String(act.targetBatch || 'BEBAS').trim() || 'BEBAS';

    const modal = document.createElement('div');
    modal.id = 'editActivityQuickModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.5); display:flex; align-items:center; justify-content:center; z-index:9999; padding:16px;';
    modal.innerHTML = `
      <div style="background:#fff; padding:20px; border-radius:14px; width:100%; max-width:450px; box-shadow:0 10px 25px rgba(0,0,0,0.2);">
        <h3 style="margin:0 0 12px; font-size:16px;">Edit Kegiatan</h3>
        <form id="formEditActivityQuick" style="display:flex; flex-direction:column; gap:10px;">
          <label style="font-size:12px; font-weight:700;">Judul Kegiatan
            <input type="text" id="editActTitle" value="${escapeHtml(act.title || '')}" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
          </label>
          <label style="font-size:12px; font-weight:700;">Tanggal
            <input type="text" id="editActDate" value="${escapeHtml(act.date || '')}" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
          </label>
          <div style="display:flex; gap:8px;">
            <label style="font-size:12px; font-weight:700; flex:1;">Kuota Umum
              <input type="number" id="editActQuota" value="${escapeHtml(act.quota || 0)}" min="0" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
            </label>
            <label style="font-size:12px; font-weight:700; flex:1;">Tipe
              <select id="editActType" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
                <option value="kuota" ${act.type !== 'biasa' ? 'selected' : ''}>Kuota / Pendaftaran</option>
                <option value="biasa" ${act.type === 'biasa' ? 'selected' : ''}>Pemberitahuan Biasa</option>
              </select>
            </label>
          </div>
          <div style="display:flex; gap:8px;">
            <label style="font-size:12px; font-weight:700; flex:1;">Target Angkatan (ketik "Bebas" atau nomor)
              <input type="text" id="editActTargetBatch" value="${escapeHtml(curBatch)}" placeholder="Bebas / 10 / 11" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
            </label>
            <label style="font-size:12px; font-weight:700; flex:1;">Butuh Berapa Orang
              <input type="number" id="editActBatchQuota" value="${Number(act.batchQuota) || 0}" min="0" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
            </label>
          </div>
          <label style="font-size:12px; font-weight:700;">Deskripsi
            <textarea id="editActDesc" rows="3" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">${escapeHtml(act.desc || '')}</textarea>
          </label>
          <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">
            <button type="button" id="cancelEditActBtn" style="padding:8px 14px; border-radius:8px; border:1px solid #d1d5db; background:#f3f4f6; cursor:pointer;">Batal</button>
            <button type="submit" id="saveEditActBtn" style="padding:8px 14px; border-radius:8px; border:none; background:#16a34a; color:#fff; font-weight:700; cursor:pointer;">Simpan Perubahan</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
    document.getElementById('cancelEditActBtn').onclick = () => modal.remove();

    document.getElementById('formEditActivityQuick').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const saveBtn = document.getElementById('saveEditActBtn');
      const rawBatch = document.getElementById('editActTargetBatch').value.trim();
      const finalBatch = !rawBatch || rawBatch.toLowerCase() === 'bebas' ? 'BEBAS' : rawBatch;
      const finalBatchQuota = Number(document.getElementById('editActBatchQuota').value) || 0;

      setButtonLoading(saveBtn, true, 'Menyimpan...');
      try {
        const res = await postApi({
          action: 'updateActivity',
          id: act.id,
          title: document.getElementById('editActTitle').value.trim(),
          date: document.getElementById('editActDate').value.trim(),
          quota: document.getElementById('editActQuota').value,
          type: document.getElementById('editActType').value,
          targetBatch: finalBatch,
          batchQuota: finalBatchQuota,
          desc: document.getElementById('editActDesc').value.trim()
        });
        if (res.status === 'success') {
          modal.remove();
          AdminPopup.showConfirm({ title: 'Sukses', message: 'Kegiatan berhasil diperbarui!' });
          await loadAdminActivities();
        } else {
          AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal memperbarui kegiatan.' });
        }
      } catch (err) {
        AdminPopup.showConfirm({ title: 'Error', message: err.message });
      } finally {
        setButtonLoading(saveBtn, false);
      }
    });
  };

  window.deleteActivity = function(id, btnEl) {
    AdminPopup.showConfirm({
      title: 'Konfirmasi',
      message: 'Hapus kegiatan ini?',
      isConfirm: true,
      onConfirm: async () => {
        setButtonLoading(btnEl, true, 'Menghapus...');
        try {
          await postApi({ action: 'deleteActivity', id });
          await loadAdminActivities();
        } finally {
          setButtonLoading(btnEl, false);
        }
      }
    });
  };

  // --- KELOLA DOKUMENTASI KEGIATAN ---
  document.getElementById('formAddDoc')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const title = document.getElementById('docTitle').value.trim();
    const date = document.getElementById('docDate').value.trim();
    const category = document.getElementById('docCategory').value;
    const desc = document.getElementById('docDesc').value.trim();
    const fileInput = document.getElementById('docImgFile');
    const urlInput = document.getElementById('docImgUrl').value.trim();

    let finalImg = urlInput;
    if (fileInput && fileInput.files && fileInput.files[0]) {
      setButtonLoading(btn, true, 'Mengompres Foto...');
      try {
        finalImg = await compressImage(fileInput.files[0], 720, 0.65);
      } catch (err) {
        setButtonLoading(btn, false);
        AdminPopup.showConfirm({ title: 'Gagal Foto', message: err.message });
        return;
      }
    }

    if (!finalImg) {
      AdminPopup.showConfirm({ title: 'Foto Kosong', message: 'Pilih file foto kegiatan atau masukkan URL gambar terlebih dahulu.' });
      return;
    }

    setButtonLoading(btn, true, 'Mempublikasikan...');
    try {
      const res = await postApi({
        action: 'addDoc',
        title,
        date,
        category,
        img: finalImg,
        desc
      });
      if (res.status === 'success') {
        AdminPopup.showConfirm({ title: 'Sukses', message: 'Artikel dokumentasi berhasil dipublikasikan!' });
        e.target.reset();
        await loadAdminDocs();
      } else {
        AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal menyimpan dokumentasi.' });
      }
    } catch (err) {
      AdminPopup.showConfirm({ title: 'Error', message: err.message });
    } finally {
      setButtonLoading(btn, false);
    }
  });

  async function loadAdminDocs() {
    const list = document.getElementById('adminDocsList');
    if (!list) return;
    list.innerHTML = '<p style="font-size:13px; color:#6b7280;">Memuat daftar dokumentasi...</p>';

    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getDocs&t=${Date.now()}`);
      const docs = await res.json();
      adminDocsCache = Array.isArray(docs) ? docs : [];

      if (!adminDocsCache.length) {
        list.innerHTML = '<p style="font-size:13px; color:#6b7280;">Belum ada dokumentasi kegiatan dipublikasikan.</p>';
        return;
      }

      list.innerHTML = [...adminDocsCache].reverse().map(d => {
        const badgeLabel = d.category === 'lomba' ? '🏆 Lomba' : '📸 Umum';
        const badgeBg = d.category === 'lomba' ? '#fef3c7; color:#92400e;' : '#e0f2fe; color:#075985;';
        const shortSnippet = String(d.desc || '').slice(0, 140) + (String(d.desc || '').length > 140 ? '...' : '');
        return `
          <div style="background:#f9fafb; padding:12px 14px; border-radius:12px; margin-bottom:12px; border:1px solid #e5e7eb; display:flex; gap:14px; align-items:flex-start; flex-wrap:wrap;">
            <img src="${escapeHtml(d.img || 'https://via.placeholder.com/120x80')}" alt="${escapeHtml(d.title)}" onclick="openZoomImage(this.src)" style="width:110px; height:78px; object-fit:cover; border-radius:8px; border:1px solid #d1d5db; cursor:zoom-in; flex-shrink:0;">
            <div style="flex:1; min-width:210px;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
                <strong style="font-size:14px;">${escapeHtml(d.title)}</strong>
                <span style="font-size:11px; background:${badgeBg} padding:2px 8px; border-radius:999px; font-weight:700;">${badgeLabel}</span>
              </div>
              <div style="font-size:12px; color:#4b5563; margin-bottom:6px;">📅 ${escapeHtml(d.date || '-')}</div>
              <p style="font-size:12.5px; color:#374151; margin:0; line-height:1.45;">${escapeHtml(shortSnippet)}</p>
            </div>
            <div style="display:flex; gap:6px; flex-shrink:0;">
              <button type="button" onclick="openEditDocModal('${escapeHtml(d.id)}')" style="background:#2563eb; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; font-weight:600;">✏️ Edit</button>
              <button type="button" onclick="deleteDocItem('${escapeHtml(d.id)}', this)" style="background:#ef4444; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; font-weight:600;">🗑️ Hapus</button>
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      list.innerHTML = `<p style="font-size:13px; color:#dc2626;">Gagal memuat dokumentasi: ${escapeHtml(err.message)}</p>`;
    }
  }

  window.openEditDocModal = function(id) {
    const doc = adminDocsCache.find(item => String(item.id) === String(id));
    if (!doc) return;

    const existing = document.getElementById('editDocQuickModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'editDocQuickModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.55); display:flex; align-items:center; justify-content:center; z-index:9999; padding:16px;';
    modal.innerHTML = `
      <div style="background:#fff; padding:20px; border-radius:14px; width:100%; max-width:500px; max-height:90vh; overflow-y:auto; box-shadow:0 10px 25px rgba(0,0,0,0.25);">
        <h3 style="margin:0 0 12px; font-size:16px;">Edit Artikel Dokumentasi</h3>
        <form id="formEditDocQuick" style="display:flex; flex-direction:column; gap:10px;">
          <label style="font-size:12px; font-weight:700;">Judul Dokumentasi
            <input type="text" id="editDocTitle" value="${escapeHtml(doc.title)}" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
          </label>
          <div style="display:flex; gap:8px;">
            <label style="font-size:12px; font-weight:700; flex:1;">Tanggal
              <input type="date" id="editDocDate" value="${escapeHtml(doc.date)}" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
            </label>
            <label style="font-size:12px; font-weight:700; flex:1;">Kategori
              <select id="editDocCategory" style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
                <option value="umum" ${doc.category !== 'lomba' ? 'selected' : ''}>Kegiatan Umum</option>
                <option value="lomba" ${doc.category === 'lomba' ? 'selected' : ''}>Dokumentasi Lomba</option>
              </select>
            </label>
          </div>
          <label style="font-size:12px; font-weight:700;">Ganti Foto (Opsional)
            <input type="file" id="editDocImgFile" accept="image/*" style="width:100%; margin-top:4px;">
          </label>
          <label style="font-size:12px; font-weight:700;">URL Foto (Kosongkan jika mempertahankan foto lama)
            <input type="url" id="editDocImgUrl" placeholder="https://..." style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
          </label>
          <label style="font-size:12px; font-weight:700;">Isi Artikel / Deskripsi Lengkap
            <textarea id="editDocDesc" rows="6" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">${escapeHtml(doc.desc)}</textarea>
          </label>
          <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">
            <button type="button" id="cancelEditDocBtn" style="padding:8px 14px; border-radius:8px; border:1px solid #d1d5db; background:#f3f4f6; cursor:pointer;">Batal</button>
            <button type="submit" id="saveEditDocBtn" style="padding:8px 14px; border-radius:8px; border:none; background:#16a34a; color:#fff; font-weight:700; cursor:pointer;">Simpan Perubahan</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
    document.getElementById('cancelEditDocBtn').onclick = () => modal.remove();

    document.getElementById('formEditDocQuick').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const saveBtn = document.getElementById('saveEditDocBtn');
      const newFile = document.getElementById('editDocImgFile')?.files?.[0];
      let updatedImg = document.getElementById('editDocImgUrl').value.trim();

      if (newFile) {
        setButtonLoading(saveBtn, true, 'Mengompres...');
        try {
          updatedImg = await compressImage(newFile, 720, 0.65);
        } catch (err) {
          setButtonLoading(saveBtn, false);
          AdminPopup.showConfirm({ title: 'Gagal Foto', message: err.message });
          return;
        }
      }

      setButtonLoading(saveBtn, true, 'Menyimpan...');
      try {
        const res = await postApi({
          action: 'updateDoc',
          id: doc.id,
          title: document.getElementById('editDocTitle').value.trim(),
          date: document.getElementById('editDocDate').value.trim(),
          category: document.getElementById('editDocCategory').value,
          img: updatedImg,
          desc: document.getElementById('editDocDesc').value.trim()
        });
        if (res.status === 'success') {
          modal.remove();
          AdminPopup.showConfirm({ title: 'Sukses', message: 'Dokumentasi berhasil diperbarui!' });
          await loadAdminDocs();
        } else {
          AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal memperbarui dokumentasi.' });
        }
      } catch (err) {
        AdminPopup.showConfirm({ title: 'Error', message: err.message });
      } finally {
        setButtonLoading(saveBtn, false);
      }
    });
  };

  window.deleteDocItem = function(id, btnEl) {
    AdminPopup.showConfirm({
      title: 'Konfirmasi Hapus',
      message: 'Hapus artikel dokumentasi ini secara permanen?',
      isConfirm: true,
      onConfirm: async () => {
        setButtonLoading(btnEl, true, 'Menghapus...');
        try {
          await postApi({ action: 'deleteDoc', id });
          await loadAdminDocs();
        } finally {
          setButtonLoading(btnEl, false);
        }
      }
    });
  };

  // --- KELOLA MODUL BUKU ---
  document.getElementById('formAddBook')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const title = document.getElementById('bookTitle').value.trim();
    const category = document.getElementById('bookCat').value.trim() || 'Umum';
    const url = document.getElementById('bookUrl').value.trim();

    if (!title) {
      AdminPopup.showConfirm({ title: 'Judul Kosong', message: 'Judul buku wajib diisi.' });
      return;
    }
    if (!isSafeHttpUrl(url)) {
      AdminPopup.showConfirm({ title: 'Link Tidak Valid', message: 'Masukkan URL buku yang diawali http:// atau https://.' });
      return;
    }

    setButtonLoading(btn, true, 'Mengupload...');
    try {
      const res = await postApi({ action: 'addBook', title, category, url });
      if (res.status === 'success') {
        AdminPopup.showConfirm({ title: 'Sukses', message: 'Modul buku berhasil ditambahkan!' });
        await loadAdminBooks();
        e.target.reset();
      } else {
        AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal mengupload buku.' });
      }
    } catch (err) {
      AdminPopup.showConfirm({ title: 'Error', message: err.message });
    } finally {
      setButtonLoading(btn, false);
    }
  });

  async function loadAdminBooks() {
    const list = document.getElementById('adminBooksList');
    if (!list) return;
    list.innerHTML = '<p style="font-size:13px; color:#6b7280;">Memuat daftar modul buku...</p>';

    try {
      const res = await fetch(`${CONFIG.APPS_SCRIPT_URL}?action=getBooks&t=${Date.now()}`);
      const books = await res.json();
      adminBooksCache = Array.isArray(books) ? books.filter(b => b && (b.title || b.url)) : [];

      if (!adminBooksCache.length) {
        list.innerHTML = '<p style="font-size:13px; color:#6b7280;">Belum ada modul buku tersimpan.</p>';
        return;
      }

      list.innerHTML = [...adminBooksCache].reverse().map(b => {
        const safeUrl = isSafeHttpUrl(b.url) ? escapeHtml(b.url.trim()) : '#';
        return `
          <div style="background:#f9fafb; padding:12px 14px; border-radius:10px; margin-bottom:10px; border:1px solid #e5e7eb; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <div style="min-width:200px; flex:1;">
              <strong style="font-size:13.5px; display:block;">📖 ${escapeHtml(b.title || 'Tanpa Judul')}</strong>
              <span style="display:inline-block; font-size:11px; background:#e0e7ff; color:#3730a3; padding:2px 8px; border-radius:999px; font-weight:700; margin-top:4px;">${escapeHtml(b.category || 'Umum')}</span>
              <div style="margin-top:6px;">
                <a href="${safeUrl}" target="_blank" rel="noopener noreferrer" style="font-size:12px; color:#2563eb; text-decoration:underline; word-break:break-all;">${escapeHtml(b.url || '-')}</a>
              </div>
            </div>
            <div style="display:flex; gap:6px; flex-shrink:0;">
              <button type="button" onclick="openEditBookModal('${escapeHtml(b.id)}')" style="background:#2563eb; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; font-weight:600;">✏️ Edit</button>
              <button type="button" onclick="deleteBook('${escapeHtml(b.id)}', this)" style="background:#ef4444; color:white; border:none; padding:6px 10px; border-radius:6px; font-size:12px; cursor:pointer; font-weight:600;">🗑️ Hapus</button>
            </div>
          </div>
        `;
      }).join('');
    } catch (err) {
      list.innerHTML = `<p style="font-size:13px; color:#dc2626;">Gagal memuat modul buku: ${escapeHtml(err.message)}</p>`;
    }
  }

  window.openEditBookModal = function(id) {
    const book = adminBooksCache.find(item => String(item.id) === String(id));
    if (!book) return;

    const existing = document.getElementById('editBookQuickModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'editBookQuickModal';
    modal.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.55); display:flex; align-items:center; justify-content:center; z-index:9999; padding:16px;';
    modal.innerHTML = `
      <div style="background:#fff; padding:20px; border-radius:14px; width:100%; max-width:440px; box-shadow:0 10px 25px rgba(0,0,0,0.25);">
        <h3 style="margin:0 0 12px; font-size:16px;">Edit Modul Buku</h3>
        <form id="formEditBookQuick" style="display:flex; flex-direction:column; gap:10px;">
          <label style="font-size:12px; font-weight:700;">Judul Buku
            <input type="text" id="editBookTitle" value="${escapeHtml(book.title || '')}" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
          </label>
          <label style="font-size:12px; font-weight:700;">Kategori
            <input type="text" id="editBookCategory" value="${escapeHtml(book.category || '')}" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
          </label>
          <label style="font-size:12px; font-weight:700;">URL File Buku (PDF / Google Drive)
            <input type="url" id="editBookUrl" value="${escapeHtml(book.url || '')}" required style="width:100%; padding:8px; border:1px solid #d1d5db; border-radius:8px; margin-top:4px; box-sizing:border-box;">
          </label>
          <div style="display:flex; justify-content:flex-end; gap:8px; margin-top:8px;">
            <button type="button" id="cancelEditBookBtn" style="padding:8px 14px; border-radius:8px; border:1px solid #d1d5db; background:#f3f4f6; cursor:pointer;">Batal</button>
            <button type="submit" id="saveEditBookBtn" style="padding:8px 14px; border-radius:8px; border:none; background:#16a34a; color:#fff; font-weight:700; cursor:pointer;">Simpan Perubahan</button>
          </div>
        </form>
      </div>
    `;

    document.body.appendChild(modal);
    document.getElementById('cancelEditBookBtn').onclick = () => modal.remove();

    document.getElementById('formEditBookQuick').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const saveBtn = document.getElementById('saveEditBookBtn');
      const updatedTitle = document.getElementById('editBookTitle').value.trim();
      const updatedCategory = document.getElementById('editBookCategory').value.trim() || 'Umum';
      const updatedUrl = document.getElementById('editBookUrl').value.trim();

      if (!isSafeHttpUrl(updatedUrl)) {
        AdminPopup.showConfirm({ title: 'Link Tidak Valid', message: 'URL buku harus diawali http:// atau https://.' });
        return;
      }

      setButtonLoading(saveBtn, true, 'Menyimpan...');
      try {
        const res = await postApi({
          action: 'updateBook',
          id: book.id,
          title: updatedTitle,
          category: updatedCategory,
          url: updatedUrl
        });
        if (res.status === 'success') {
          modal.remove();
          AdminPopup.showConfirm({ title: 'Sukses', message: 'Modul buku berhasil diperbarui!' });
          await loadAdminBooks();
        } else {
          AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal memperbarui buku.' });
        }
      } catch (err) {
        AdminPopup.showConfirm({ title: 'Error', message: err.message });
      } finally {
        setButtonLoading(saveBtn, false);
      }
    });
  };

  window.deleteBook = function(id, btnEl) {
    AdminPopup.showConfirm({
      title: 'Konfirmasi',
      message: 'Hapus modul buku ini?',
      isConfirm: true,
      onConfirm: async () => {
        setButtonLoading(btnEl, true, 'Menghapus...');
        try {
          const res = await postApi({ action: 'deleteBook', id });
          if (res.status === 'success') {
            await loadAdminBooks();
          } else {
            AdminPopup.showConfirm({ title: 'Gagal', message: res.message || 'Gagal menghapus buku.' });
          }
        } catch (err) {
          AdminPopup.showConfirm({ title: 'Error', message: err.message });
        } finally {
          setButtonLoading(btnEl, false);
        }
      }
    });
  };

  // --- KELOLA BERANDA ---
  document.getElementById('formEditHomeHero')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]');
    const title = document.getElementById('editHeroTitle').value;
    const desc = document.getElementById('editHeroDesc').value;
    const time = document.getElementById('editScheduleTime').value;
    const loc = document.getElementById('editScheduleLoc').value;
    const totalMembers = document.getElementById('editStatTotal').value;
    const currentBatch = document.getElementById('editStatBatch').value;

    setButtonLoading(btn, true, 'Menyimpan Beranda...');
    try {
      const [r1, r2, r3] = await Promise.all([
        postApi({ action: 'saveHero', title, desc }),
        postApi({ action: 'saveSchedule', time, loc }),
        postApi({ action: 'saveStats', totalMembers, currentBatch })
      ]);

      if (r1.status === 'success' && r2.status === 'success' && r3.status === 'success') {
        AdminPopup.showConfirm({ title: 'Sukses', message: 'Pengaturan Beranda & Statistik berhasil disimpan!' });
        await loadCurrentHomeConfig();
      } else {
        AdminPopup.showConfirm({ title: 'Gagal', message: 'Sebagian data gagal disimpan ke spreadsheet.' });
      }
    } catch (err) {
      AdminPopup.showConfirm({ title: 'Error', message: 'Gagal menyimpan beranda: ' + err.message });
    } finally {
      setButtonLoading(btn, false);
    }
  });

  fetchAdminData();
});