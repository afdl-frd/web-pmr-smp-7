(function () {
  const STORAGE_KEY = 'siamo_pmr_slime_pet_v13';

  // Ganti dengan path foto latar belakang buatanmu sendiri di popup peliharaan
  const SLIME_STAGE_BG = 'assets/images/bg.jpg';

  const ITEM_ASSETS = {
    food: 'assets/images/rumput.png',
    drink: 'assets/images/air.png',
    medicine: 'assets/images/obat.png'
  };

  const REALTIME_CONFIG = {
    hungerMsPerPoint: 18 * 60 * 1000,
    thirstMsPerPoint: 12 * 60 * 1000,
    restingEnergyMsPerPoint: 30 * 1000, // 1% energi pulih tiap 30 detik saat tidur/istirahat
    sickHpMsPerPoint: 6 * 60 * 1000,
    medicineCooldownMs: 2 * 60 * 1000,
    maxSafeMedicineCount: 2,
    randomSickCheckMs: 15 * 60 * 1000,
    randomSickChance: 0.12
  };

  const MASCOTS = {
    mochi: `
      <div class="home-slime-wrap" aria-label="Peliharaan PMI Beranda">
        <div id="homeSlimePet" class="cute-pet-visual home-pet-scale"></div>
      </div>
    `,
    koko: `
      <svg viewBox="0 0 48 48" width="32" height="32" aria-label="Koko Jadwal">
        <rect x="7" y="10" width="34" height="30" rx="12" fill="#fff3b0" stroke="#1e293b" stroke-width="2.6"/>
        <circle class="cute-eye" cx="19" cy="24" r="2.6" fill="#1e293b"/>
        <circle class="cute-eye" cx="29" cy="24" r="2.6" fill="#1e293b"/>
        <path d="M21 29 Q24 32 27 29" fill="none" stroke="#1e293b" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    `,
    pipo: `
      <svg viewBox="0 0 48 48" width="32" height="32" aria-label="Pipo Materi">
        <rect x="8" y="11" width="32" height="28" rx="11" fill="#d8f8e8" stroke="#1e293b" stroke-width="2.6"/>
        <circle class="cute-eye" cx="19" cy="24" r="2.6" fill="#1e293b"/>
        <circle class="cute-eye" cx="29" cy="24" r="2.6" fill="#1e293b"/>
        <circle cx="24" cy="30" r="2.2" fill="#ff5a6e"/>
      </svg>
    `,
    mimi: `
      <svg viewBox="0 0 48 48" width="32" height="32" aria-label="Mimi Poin">
        <rect x="8" y="11" width="32" height="28" rx="13" fill="#efe5ff" stroke="#1e293b" stroke-width="2.6"/>
        <circle class="cute-eye" cx="19" cy="24" r="2.6" fill="#1e293b"/>
        <circle class="cute-eye" cx="29" cy="24" r="2.6" fill="#1e293b"/>
        <path d="M20 29 Q24 32.5 28 29" fill="none" stroke="#1e293b" stroke-width="2.4" stroke-linecap="round"/>
      </svg>
    `
  };

  const defaultPetState = {
    name: 'Mochi',
    species: 'slime',   // 'slime' | 'cat' | 'dog'
    color: '#38bdf8',
    pattern: 'solid',   // 'solid' | 'stripes' | 'spots' | 'tuxedo'
    level: 1,
    xp: 0,
    hp: 100,
    energy: 100,
    thirst: 100,
    hunger: 100,
    medDoseCount: 0,
    lastMedAt: 0,
    deathReason: '',
    resting: false,
    sick: false,
    dead: false,
    adopted: false,
    quoteIndex: 0,
    lastUpdated: Date.now()
  };

  let petState = loadPetState();
  let singleClickTimer = null;
  let bubbleHideTimer = null;
  let mouthTimer = null;
  let isEatingOrDrinking = false;
  let petRefs = null;
  let draggedItemType = null;
  let dragGhostEl = null;
  let prevHtmlOverflow = '';
  let prevBodyOverflow = '';
  let prevHtmlOverscroll = '';
  let prevBodyOverscroll = '';

  function removeDragGhost() {
    if (dragGhostEl && dragGhostEl.parentNode) {
      dragGhostEl.parentNode.removeChild(dragGhostEl);
    }
    dragGhostEl = null;
  }

  function createDragGhost(card, clientX, clientY) {
    removeDragGhost();
    const img = card.querySelector('img');
    const ghost = document.createElement('div');
    ghost.className = 'cute-drag-ghost';
    if (img) {
      const cloneImg = document.createElement('img');
      cloneImg.src = img.src;
      cloneImg.alt = '';
      ghost.appendChild(cloneImg);
    }
    ghost.style.left = clientX + 'px';
    ghost.style.top = clientY + 'px';
    document.body.appendChild(ghost);
    dragGhostEl = ghost;
  }

  function moveDragGhost(clientX, clientY) {
    if (!dragGhostEl) return;
    dragGhostEl.style.left = clientX + 'px';
    dragGhostEl.style.top = clientY + 'px';
  }

  function setBackgroundScrollLocked(locked) {
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    if (!htmlEl || !bodyEl) return;

    if (locked) {
      if (!bodyEl.dataset.petScrollLocked) {
        prevHtmlOverflow = htmlEl.style.overflow;
        prevBodyOverflow = bodyEl.style.overflow;
        prevHtmlOverscroll = htmlEl.style.overscrollBehavior;
        prevBodyOverscroll = bodyEl.style.overscrollBehavior;
        bodyEl.dataset.petScrollLocked = '1';
      }
      htmlEl.style.overflow = 'hidden';
      bodyEl.style.overflow = 'hidden';
      htmlEl.style.overscrollBehavior = 'none';
      bodyEl.style.overscrollBehavior = 'none';
    } else if (bodyEl.dataset.petScrollLocked) {
      htmlEl.style.overflow = prevHtmlOverflow;
      bodyEl.style.overflow = prevBodyOverflow;
      htmlEl.style.overscrollBehavior = prevHtmlOverscroll;
      bodyEl.style.overscrollBehavior = prevBodyOverscroll;
      delete bodyEl.dataset.petScrollLocked;
    }
  }

  function closeSlimeGamePopup() {
    removeDragGhost();
    draggedItemType = null;
    if (!petRefs || !petRefs.overlay) return;
    petRefs.overlay.classList.add('hidden');
    setBackgroundScrollLocked(false);
  }

  function clampStat(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.min(100, Math.round(num)));
  }

  function sanitizeName(raw) {
    const cleaned = String(raw || '').replace(/\s+/g, ' ').trim().slice(0, 18);
    return cleaned || 'Mochi';
  }

  function getXpNeeded(level) {
    const lv = Math.max(1, Number(level) || 1);
    return lv * 50;
  }

  function addPetXp(amount) {
    if (!petState.adopted || petState.dead) return false;
    petState.xp = Math.max(0, (Number(petState.xp) || 0) + amount);
    let leveledUp = false;
    while (petState.xp >= getXpNeeded(petState.level)) {
      petState.xp -= getXpNeeded(petState.level);
      petState.level += 1;
      leveledUp = true;
    }
    return leveledUp;
  }

  function getQuotes() {
    const n = petState.name || 'Mochi';
    return [
      `BLIP! Halo! Aku ${n} (Lv.${petState.level}). Semangat berkegiatan dan belajar hari ini ya!`,
      `ZAP! Jangan lupa cek jadwal latihan, materi, dan poin kamu ya!`,
      `POP! Klik 1x ngobrol komik, klik 2x buka Mini Game ${n}!`,
      `YUM! Drag makanan, minuman, atau obat ke ${n}!`
    ];
  }

  function loadPetState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (!parsed) return Object.assign({}, defaultPetState, { lastUpdated: Date.now() });
      return Object.assign({}, defaultPetState, parsed, {
        name: sanitizeName(parsed.name),
        level: Math.max(1, Number(parsed.level) || 1),
        xp: Math.max(0, Number(parsed.xp) || 0),
        hp: clampStat(typeof parsed.hp === 'number' ? parsed.hp : 100),
        energy: clampStat(typeof parsed.energy === 'number' ? parsed.energy : 100),
        thirst: clampStat(typeof parsed.thirst === 'number' ? parsed.thirst : 100),
        hunger: clampStat(typeof parsed.hunger === 'number' ? parsed.hunger : 100),
        medDoseCount: Math.max(0, Number(parsed.medDoseCount) || 0),
        lastMedAt: typeof parsed.lastMedAt === 'number' ? parsed.lastMedAt : 0,
        deathReason: typeof parsed.deathReason === 'string' ? parsed.deathReason : '',
        resting: Boolean(parsed.resting),
        lastUpdated: typeof parsed.lastUpdated === 'number' ? parsed.lastUpdated : Date.now()
      });
    } catch (err) {
      return Object.assign({}, defaultPetState, { lastUpdated: Date.now() });
    }
  }

  function savePetState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(petState));
    } catch (err) {
      // Abaikan error penyimpanan
    }
  }

  function killPet(reason) {
    petState.hp = 0;
    petState.dead = true;
    petState.deathReason = reason || 'hunger';
    petState.resting = false;
    petState.sick = false;
    petState.medDoseCount = 0;
    petState.adopted = false;
    isEatingOrDrinking = false;
  }

  function syncRealtimeStats(now) {
    const currentNow = typeof now === 'number' ? now : Date.now();
    if (!petState.adopted || petState.dead) return;

    if (petState.medDoseCount > 0 && currentNow - petState.lastMedAt >= REALTIME_CONFIG.medicineCooldownMs) {
      petState.medDoseCount = 0;
    }

    const elapsed = Math.max(0, currentNow - petState.lastUpdated);
    if (elapsed <= 0) return;

    if (petState.resting) {
      const energyGain = Math.floor(elapsed / REALTIME_CONFIG.restingEnergyMsPerPoint);
      if (energyGain > 0) {
        petState.energy = clampStat(petState.energy + energyGain);
        petState.lastUpdated += energyGain * REALTIME_CONFIG.restingEnergyMsPerPoint;
        if (petState.energy >= 100) {
          petState.energy = 100;
          petState.resting = false;
        }
      }
      return;
    }

    const hungerDrop = Math.floor(elapsed / REALTIME_CONFIG.hungerMsPerPoint);
    const thirstDrop = Math.floor(elapsed / REALTIME_CONFIG.thirstMsPerPoint);

    if (hungerDrop > 0) {
      petState.hunger = clampStat(petState.hunger - hungerDrop);
      petState.lastUpdated += hungerDrop * REALTIME_CONFIG.hungerMsPerPoint;
    }

    if (thirstDrop > 0) {
      petState.thirst = clampStat(petState.thirst - thirstDrop);
      petState.lastUpdated += thirstDrop * REALTIME_CONFIG.thirstMsPerPoint;
    }

    if (petState.sick && petState.hp > 0) {
      const hpDrop = Math.floor((currentNow - petState.lastUpdated) / REALTIME_CONFIG.sickHpMsPerPoint);
      if (hpDrop > 0) {
        petState.hp = clampStat(petState.hp - hpDrop);
      }
    }

    if (petState.hunger <= 0) {
      petState.hunger = 0;
      killPet('hunger');
    }
  }

  function darkenHex(hex, amount = 50) {
    const clean = String(hex || '#38bdf8').replace('#', '');
    const num = parseInt(clean.length === 6 ? clean : '38bdf8', 16);
    const r = Math.max(0, (num >> 16) - amount);
    const g = Math.max(0, ((num >> 8) & 0x00FF) - amount);
    const b = Math.max(0, (num & 0x0000FF) - amount);
    return `rgb(${r}, ${g}, ${b})`;
  }

  function buildPatternSvg(pattern, darkColor) {
    if (pattern === 'stripes') {
      return `
        <path d="M40 58 L54 62 M38 72 L53 74 M100 58 L86 62 M102 72 L87 74 M63 40 L63 50 M77 40 L77 50"
              stroke="${darkColor}" stroke-width="3.6" stroke-linecap="round"/>
      `;
    }
    if (pattern === 'spots') {
      return `
        <circle cx="46" cy="64" r="5.5" fill="${darkColor}" opacity="0.85"/>
        <circle cx="94" cy="68" r="6" fill="${darkColor}" opacity="0.85"/>
        <circle cx="52" cy="94" r="4.8" fill="${darkColor}" opacity="0.85"/>
        <circle cx="88" cy="96" r="5.2" fill="${darkColor}" opacity="0.85"/>
      `;
    }
    if (pattern === 'tuxedo') {
      return `
        <ellipse cx="70" cy="94" rx="16" ry="18" fill="#ffffff"/>
        <path d="M58 72 Q70 81 82 72 L78 85 L62 85 Z" fill="#ffffff"/>
      `;
    }
    return '';
  }

  function renderPetSvgMarkup() {
    const { name, species, color, pattern, sick, dead, hunger, thirst, resting } = petState;
    const baseColor = sick && !dead ? '#818cf8' : color;
    const dark = darkenHex(baseColor, 55);

    if (dead) {
      return `
        <svg viewBox="0 0 140 125" width="126" height="112" aria-label="${name} Mati">
          <path d="M36 108 L36 46 A34 34 0 0 1 104 46 L104 108 Z" fill="#94a3b8" stroke="#111118" stroke-width="3.6"/>
          <rect x="26" y="104" width="88" height="12" rx="4" fill="#64748b" stroke="#111118" stroke-width="3.6"/>
          <text x="70" y="64" text-anchor="middle" font-size="16" font-weight="900" fill="#111118">R.I.P</text>
          <text x="70" y="82" text-anchor="middle" font-size="9" font-weight="800" fill="#1e293b">${name}</text>
        </svg>
      `;
    }

    const belowHalf = !resting && (hunger < 50 || thirst < 50);
    const lowHunger = !resting && (hunger <= 25 || sick);

    const eyeSvg = resting
      ? `<path d="M51 68 Q56 72 61 68" stroke="#111118" stroke-width="2.8" fill="none" stroke-linecap="round"/>
         <path d="M79 68 Q84 72 89 68" stroke="#111118" stroke-width="2.8" fill="none" stroke-linecap="round"/>`
      : lowHunger
        ? `<text x="54" y="72" font-size="13" font-weight="900" fill="#111118">&gt;</text>
           <text x="78" y="72" font-size="13" font-weight="900" fill="#111118">&lt;</text>`
        : `<circle cx="56" cy="68" r="5" fill="#111118"/>
           <circle cx="84" cy="68" r="5" fill="#111118"/>
           <circle cx="58" cy="66" r="1.8" fill="#ffffff"/>
           <circle cx="86" cy="66" r="1.8" fill="#ffffff"/>`;

    const mouthAndTongueSvg = isEatingOrDrinking
      ? `<g class="pet-mouth-group">
           <ellipse class="pet-mouth-open-shape" cx="70" cy="83" rx="10" ry="9" fill="#ff5454" stroke="#111118" stroke-width="2.6"/>
         </g>`
      : resting
        ? `<g class="pet-mouth-group">
             <circle cx="70" cy="81" r="3" fill="none" stroke="#111118" stroke-width="2.2"/>
           </g>`
        : belowHalf
          ? `<g class="pet-mouth-group">
               <path class="pet-mouth-path" d="M62 81 Q70 87 78 81" stroke="#111118" stroke-width="2.8" fill="none" stroke-linecap="round"/>
               <path class="pet-tongue-shape" d="M66 83 L66 91 A4 4 0 0 0 74 91 L74 83 Z" fill="#fb7185" stroke="#111118" stroke-width="2.2"/>
             </g>`
          : lowHunger
            ? `<g class="pet-mouth-group">
                 <path class="pet-mouth-path" d="M62 84 Q70 78 78 84" stroke="#111118" stroke-width="2.8" fill="none" stroke-linecap="round"/>
               </g>`
            : `<g class="pet-mouth-group">
                 <path class="pet-mouth-path" d="M61 80 Q70 89 79 80" stroke="#111118" stroke-width="2.8" fill="none" stroke-linecap="round"/>
               </g>`;

    const sweatSvg = belowHalf
      ? `<g class="pet-sweat-drops">
           <path d="M108 44 C108 44, 114 52, 114 56 A6 6 0 0 1 102 56 C102 52, 108 44, 108 44 Z" fill="#38bdf8" stroke="#111118" stroke-width="2.2"/>
           <path d="M28 56 C28 56, 32 61, 32 64 A4 4 0 0 1 24 64 C24 61, 28 56, 28 56 Z" fill="#38bdf8" stroke="#111118" stroke-width="2"/>
         </g>`
      : '';

    const zzzSvg = resting
      ? `<text x="104" y="34" font-size="13" font-weight="900" fill="#1e293b">Zzz</text>`
      : '';

    const hatSvg = `
      <g transform="translate(38, 4)">
        <path d="M8 22 C12 5, 52 5, 56 22 Z" fill="#ff5a6e" stroke="#111118" stroke-width="2.6"/>
        <rect x="4" y="20" width="56" height="5" rx="2.5" fill="#ffffff" stroke="#111118" stroke-width="2.4"/>
        <rect x="29.5" y="9" width="5" height="9" rx="1.5" fill="#ffffff"/>
        <rect x="27.5" y="11" width="9" height="5" rx="1.5" fill="#ffffff"/>
      </g>
    `;

    if (species === 'slime') {
      return `
        <svg viewBox="0 0 140 125" width="126" height="112" aria-label="Slime ${name}">
          <ellipse cx="70" cy="110" rx="42" ry="6.5" fill="rgba(17,24,39,0.15)"/>
          <path d="M26 92 C26 52, 46 34, 70 34 C94 34, 114 52, 114 92 C114 106, 98 111, 70 111 C42 111, 26 106, 26 92 Z"
                fill="${baseColor}" stroke="#111118" stroke-width="3.6"/>
          <ellipse cx="50" cy="52" rx="9" ry="4.5" transform="rotate(-20 50 52)" fill="rgba(255,255,255,0.6)"/>
          ${eyeSvg}
          ${mouthAndTongueSvg}
          ${sweatSvg}
          ${zzzSvg}
          ${hatSvg}
        </svg>
      `;
    }

    if (species === 'cat') {
      const patternLayer = buildPatternSvg(pattern, dark);
      return `
        <svg viewBox="0 0 140 125" width="126" height="112" aria-label="Kucing ${name}">
          <ellipse cx="70" cy="111" rx="38" ry="6" fill="rgba(17,24,39,0.15)"/>
          <path d="M102 94 Q126 80 120 58" stroke="${baseColor}" stroke-width="9" fill="none" stroke-linecap="round"/>
          <path d="M102 94 Q126 80 120 58" stroke="#111118" stroke-width="3" fill="none" stroke-linecap="round"/>
          <polygon points="36,52 32,22 56,40" fill="${baseColor}" stroke="#111118" stroke-width="3.5" stroke-linejoin="round"/>
          <polygon points="104,52 108,22 84,40" fill="${baseColor}" stroke="#111118" stroke-width="3.5" stroke-linejoin="round"/>
          <polygon points="39,47 36,28 51,40" fill="#fda4af"/>
          <polygon points="101,47 104,28 89,40" fill="#fda4af"/>
          <rect x="34" y="38" width="72" height="72" rx="32" fill="${baseColor}" stroke="#111118" stroke-width="3.6"/>
          ${patternLayer}
          <path d="M22 72 L38 74 M22 80 L38 79 M118 72 L102 74 M118 80 L102 79" stroke="#111118" stroke-width="2.2" stroke-linecap="round"/>
          <polygon points="66,74 74,74 70,79" fill="#fb7185"/>
          ${eyeSvg}
          ${mouthAndTongueSvg}
          ${sweatSvg}
          ${zzzSvg}
        </svg>
      `;
    }

    const patternLayer = buildPatternSvg(pattern, dark);
    return `
      <svg viewBox="0 0 140 125" width="126" height="112" aria-label="Anjing ${name}">
        <ellipse cx="70" cy="111" rx="38" ry="6" fill="rgba(17,24,39,0.15)"/>
        <path d="M103 88 Q124 74 118 62" stroke="${dark}" stroke-width="9" fill="none" stroke-linecap="round"/>
        <ellipse cx="30" cy="60" rx="11" ry="21" transform="rotate(14 30 60)" fill="${dark}" stroke="#111118" stroke-width="3.4"/>
        <ellipse cx="110" cy="60" rx="11" ry="21" transform="rotate(-14 110 60)" fill="${dark}" stroke="#111118" stroke-width="3.4"/>
        <rect x="34" y="36" width="72" height="74" rx="32" fill="${baseColor}" stroke="#111118" stroke-width="3.6"/>
        ${patternLayer}
        <ellipse cx="70" cy="80" rx="15" ry="11" fill="#fef3c7" stroke="#111118" stroke-width="2.2"/>
        <ellipse cx="70" cy="75" rx="5.5" ry="3.5" fill="#111118"/>
        ${eyeSvg}
        ${mouthAndTongueSvg}
        ${sweatSvg}
        ${zzzSvg}
      </svg>
    `;
  }

  function startMouthAnimation(durationMs) {
    if (!petState.adopted || petState.dead) return;
    const ms = typeof durationMs === 'number' ? durationMs : 1100;
    isEatingOrDrinking = true;

    const svgHtml = renderPetSvgMarkup();
    if (petRefs && petRefs.slimeBody) {
      petRefs.slimeBody.innerHTML = svgHtml;
    }
    const homeSlime = document.getElementById('homeSlimePet');
    if (homeSlime) {
      homeSlime.innerHTML = svgHtml;
    }

    clearTimeout(mouthTimer);
    mouthTimer = setTimeout(function () {
      isEatingOrDrinking = false;
      renderPetUI();
    }, ms);
  }

  function toggleSleepMode() {
    syncRealtimeStats();
    const refs = ensureSlimePopupUI();
    if (!petState.adopted || petState.dead) return;

    if (petState.resting) {
      if (petState.energy <= 0) {
        refs.logText.textContent = `Energi ${petState.name} masih 0%! Biarkan tidur dulu agar pulih.`;
        renderPetUI();
        return;
      }
      petState.resting = false;
      petState.lastUpdated = Date.now();
      refs.logText.textContent = `${petState.name} bangun tidur (Energi ${petState.energy}%).`;
    } else {
      if (petState.energy >= 100) {
        refs.logText.textContent = `Energi ${petState.name} sudah penuh (100%), belum perlu tidur!`;
        renderPetUI();
        return;
      }
      petState.resting = true;
      petState.lastUpdated = Date.now();
      refs.logText.textContent = `${petState.name} sedang tidur untuk memulihkan energi...`;
    }
    renderPetUI();
  }

  function applyCareAction(type) {
    syncRealtimeStats();
    const refs = ensureSlimePopupUI();
    const homeSlime = document.getElementById('homeSlimePet');

    if (!petState.adopted || petState.dead) return;

    if (type === 'rest') {
      toggleSleepMode();
      return;
    }

    if (petState.resting && type !== 'medicine') {
      refs.logText.textContent = `${petState.name} sedang tidur! Tunggu energi pulih atau tekan "Bangun".`;
      renderPetUI();
      return;
    }

    if (type === 'play') {
      if (petState.hp <= 0) {
        refs.logText.textContent = `Darah ${petState.name} habis! Drag atau klik Obat dulu ya.`;
        renderPetUI();
        return;
      }
      if (petState.energy <= 0) {
        petState.energy = 0;
        petState.resting = true;
        petState.lastUpdated = Date.now();
        refs.logText.textContent = `Energi ${petState.name} habis! Otomatis tidur untuk memulihkan energi.`;
        renderPetUI();
        return;
      }
      if (petState.energy < 14) {
        refs.logText.textContent = `Energi ${petState.name} terlalu lelah (${petState.energy}%)! Klik "Tidur" dulu.`;
        renderPetUI();
        return;
      }

      petState.energy = clampStat(petState.energy - 14);
      petState.hunger = clampStat(petState.hunger - 10);
      petState.thirst = clampStat(petState.thirst - 12);

      if (petState.hunger <= 0) {
        petState.hunger = 0;
        killPet('hunger');
        renderPetUI();
        return;
      }

      if (petState.energy <= 0) {
        petState.energy = 0;
        petState.resting = true;
      }

      if (!petState.sick) petState.hp = clampStat(petState.hp + 2);
      const leveledUp = addPetXp(15);
      petState.lastUpdated = Date.now();

      [refs.slimeBody, homeSlime].forEach(function (el) {
        if (!el) return;
        el.classList.remove('jump-happy');
        void el.offsetWidth;
        el.classList.add('jump-happy');
        setTimeout(function () {
          el.classList.remove('jump-happy');
        }, 450);
      });

      refs.logText.textContent = petState.resting
        ? `Energi ${petState.name} habis! Otomatis tidur untuk memulihkan energi.`
        : leveledUp
          ? `LEVEL UP! ${petState.name} naik ke Level ${petState.level}! (Energi -14%, Lapar -10%, Haus -12%)`
          : `Asik! ${petState.name} diajak main (+15 XP, Energi -14%, Lapar -10%, Haus -12%).`;
    } else if (type === 'food') {
      if (petState.hunger >= 100) {
        petState.hunger = 100;
        refs.logText.textContent = `Perut ${petState.name} sudah kenyang (100%), tidak bisa makan lagi!`;
        renderPetUI();
        return;
      }
      petState.hunger = clampStat(petState.hunger + 25);
      if (!petState.sick) petState.hp = clampStat(petState.hp + 4);
      const leveledUp = addPetXp(10);
      petState.lastUpdated = Date.now();
      startMouthAnimation(1150);
      refs.logText.textContent = leveledUp
        ? `Nyam & LEVEL UP! ${petState.name} sekarang Level ${petState.level}! (+25% Lapar)`
        : `Nyam! ${petState.name} membuka mulut & makan (+25% Lapar, +10 XP).`;
    } else if (type === 'drink') {
      if (petState.thirst >= 100) {
        petState.thirst = 100;
        refs.logText.textContent = `${petState.name} sudah tidak haus (100%), tidak bisa minum lagi!`;
        renderPetUI();
        return;
      }
      petState.thirst = clampStat(petState.thirst + 25);
      if (!petState.sick) petState.hp = clampStat(petState.hp + 4);
      const leveledUp = addPetXp(10);
      petState.lastUpdated = Date.now();
      startMouthAnimation(1150);
      refs.logText.textContent = leveledUp
        ? `Glek & LEVEL UP! ${petState.name} sekarang Level ${petState.level}! (+25% Haus)`
        : `Glek glek! ${petState.name} membuka mulut & minum (+25% Haus, +10 XP).`;
    } else if (type === 'medicine') {
      const now = Date.now();
      if (now - petState.lastMedAt >= REALTIME_CONFIG.medicineCooldownMs) {
        petState.medDoseCount = 0;
      }
      const extraDose = petState.sick ? 1 : 2;
      petState.medDoseCount += extraDose;
      petState.lastMedAt = now;

      if (petState.medDoseCount > REALTIME_CONFIG.maxSafeMedicineCount) {
        const petName = petState.name;
        killPet('overdose');
        renderPetUI();
        refs.logText.textContent = `OVERDOSIS! ${petName} mati karena terlalu banyak obat!`;
        return;
      }

      petState.sick = false;
      petState.hp = clampStat(petState.hp + 35);
      const leveledUp = addPetXp(12);
      petState.lastUpdated = now;
      startMouthAnimation(1150);
      refs.logText.textContent = leveledUp
        ? `Pulih & LEVEL UP! ${petState.name} sekarang Level ${petState.level}!`
        : `Am! Obat diminum, ${petState.name} pulih (+35% Darah). Hati-hati overdosis!`;
    }

    renderPetUI();
  }

  function confirmAdoptPet() {
    if (!petRefs) return;
    petState.name = sanitizeName(petRefs.nameInput.value);
    petState.species = petRefs.speciesSelect.value;
    petState.color = petRefs.colorInput.value;
    petState.pattern = petRefs.patternSelect.value;
    petState.level = 1;
    petState.xp = 0;
    petState.hp = 100;
    petState.energy = 100;
    petState.thirst = 100;
    petState.hunger = 100;
    petState.medDoseCount = 0;
    petState.lastMedAt = 0;
    petState.deathReason = '';
    petState.resting = false;
    petState.sick = false;
    petState.dead = false;
    petState.adopted = true;
    petState.lastUpdated = Date.now();
    isEatingOrDrinking = false;
    renderPetUI();
    petRefs.logText.textContent = `${petState.name} resmi diadopsi (Lv.1)! Yuk rawat & ajak main.`;
  }

  function ensureSlimePopupUI() {
    if (petRefs) return petRefs;

    const styleEl = document.createElement('style');
    styleEl.id = 'cute-slime-pet-styles';
    styleEl.textContent = [
      '.home-slime-wrap { position: relative; display: inline-flex; align-items: center; justify-content: center; padding-top: 6px; }',
      '.home-pet-scale { transform-origin: bottom center; }',
      '.cute-comic-bubble { position: fixed; max-width: 260px; background: #ffd22e; color: #111118; border: 3px solid #111118; border-radius: 16px; padding: 10px 13px; font-size: 12px; font-weight: 900; line-height: 1.35; letter-spacing: 0.2px; transform: rotate(-2deg); box-shadow: 5px 5px 0 #111118; z-index: 9998; pointer-events: none; animation: comicPopIn 0.2s cubic-bezier(0.2, 1.4, 0.4, 1); }',
      '.cute-comic-bubble::before { content: ""; position: absolute; bottom: -11px; right: 24px; width: 0; height: 0; border-left: 8px solid transparent; border-right: 8px solid transparent; border-top: 11px solid #111118; }',
      '.cute-comic-bubble::after { content: ""; position: absolute; bottom: -7px; right: 26px; width: 0; height: 0; border-left: 6px solid transparent; border-right: 6px solid transparent; border-top: 8px solid #ffd22e; }',
      '.cute-comic-bubble.is-sick-comic { background: #ff5454; color: #ffffff; }',
      '.cute-comic-bubble.is-sick-comic::after { border-top-color: #ff5454; }',
      '.cute-comic-bubble.hidden { display: none !important; }',
      '@keyframes comicPopIn { 0% { opacity: 0; transform: scale(0.75) rotate(-6deg); } 100% { opacity: 1; transform: scale(1) rotate(-2deg); } }',

      '.cute-slime-overlay { position: fixed; inset: 0; background: rgba(17, 17, 24, 0.65); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 10000; overscroll-behavior: contain; touch-action: none; }',
      '.cute-slime-overlay.hidden { display: none !important; }',
      '.cute-slime-card { width: 100%; max-width: 450px; background: #ffffff; color: #111118; border: 2.5px solid #111118; border-radius: 24px; padding: 18px; box-shadow: 7px 7px 0 #ffd22e; max-height: 92vh; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; -webkit-overflow-scrolling: touch; }',
      '.cute-slime-top { display: flex; align-items: center; justify-content: space-between; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 2px solid #111118; }',
      '.cute-slime-top h3 { margin: 0; font-size: 17px; font-weight: 900; }',
      '.cute-slime-close { width: 30px; height: 30px; border-radius: 9px; border: 2px solid #111118; background: #ff5454; color: #ffffff; font-weight: 900; cursor: pointer; }',
      '.cute-pet-custom-box { margin-bottom: 12px; background: #fffdf7; border: 2px solid #111118; border-radius: 14px; padding: 10px; }',
      '.cute-pet-custom-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 10px; }',
      '.cute-pet-custom-field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; font-weight: 900; }',
      '.cute-pet-custom-field input[type="text"], .cute-pet-custom-field select, .cute-pet-custom-field input[type="color"] { border: 2px solid #111118; border-radius: 8px; padding: 5px 7px; font-size: 11px; font-weight: 800; background: #ffffff; }',
      '.cute-color-swatches { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; }',
      '.cute-swatch-btn { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #111118; padding: 0; cursor: pointer; }',
      '.cute-slime-sick-notice { background: #ff5454; color: #ffffff; border: 2px solid #111118; border-radius: 12px; padding: 8px 12px; font-size: 12px; font-weight: 900; margin-bottom: 10px; box-shadow: 3px 3px 0 #111118; }',
      '.cute-slime-sick-notice.hidden { display: none !important; }',
      '.cute-slime-stage { background-color: #fffdf7; background-image: linear-gradient(180deg, rgba(255, 253, 247, 0.35) 0%, rgba(255, 253, 247, 0.15) 60%, rgba(255, 253, 247, 0.55) 100%), url("' + SLIME_STAGE_BG + '"); background-size: cover, cover; background-position: center, center; border: 2.5px solid #111118; border-radius: 18px; padding: 14px; text-align: center; margin-bottom: 12px; transition: transform 0.16s ease, box-shadow 0.16s ease; touch-action: none; }',
      '.cute-slime-stage.drag-over { box-shadow: inset 0 0 0 4px #111118; transform: scale(1.01); }',
      '.cute-pet-visual { position: relative; display: inline-flex; align-items: center; justify-content: center; margin: 4px auto 6px; animation: slimeIdleAlive 2.4s ease-in-out infinite; transform-origin: bottom center; }',
      '.cute-pet-visual.resting { animation: petSleepBreathe 2.8s ease-in-out infinite; }',
      '.cute-pet-visual.sick { animation: slimeSickWobble 1.2s ease-in-out infinite; }',
      '.cute-pet-visual.dead { animation: none; opacity: 0.92; }',
      '.cute-pet-visual.jump-happy { animation: slimeJumpAnim 0.45s ease; }',
      '.pet-sweat-drops { animation: sweatPulse 1.3s ease-in-out infinite; }',
      '@keyframes petSleepBreathe { 0%, 100% { transform: scaleX(1.03) scaleY(0.94); } 50% { transform: scaleX(1.06) scaleY(0.91); } }',
      '@keyframes sweatPulse { 0%, 100% { transform: translateY(0); opacity: 0.95; } 50% { transform: translateY(3px); opacity: 1; } }',
      '@keyframes slimeIdleAlive { 0%, 100% { transform: scaleX(1) scaleY(1) translateY(0); } 50% { transform: scaleX(1.05) scaleY(0.93) translateY(2px); } }',
      '@keyframes slimeSickWobble { 0%, 100% { transform: rotate(-3deg) scaleY(0.96); } 50% { transform: rotate(3deg) scaleY(1); } }',
      '@keyframes slimeJumpAnim { 0% { transform: translateY(0) scale(1); } 45% { transform: translateY(-14px) scale(0.95, 1.06); } 100% { transform: translateY(0) scale(1); } }',
      '.cute-slime-badge { display: inline-block; background: #ffffff; border: 2px solid #111118; border-radius: 999px; padding: 3px 12px; font-size: 11px; font-weight: 900; }',
      '.cute-slime-log { margin: 8px 0 0; font-size: 11.5px; font-weight: 900; background: rgba(255, 255, 255, 0.9); display: inline-block; padding: 4px 10px; border-radius: 10px; border: 1.5px solid #111118; }',
      '.cute-slime-bars { display: flex; flex-direction: column; gap: 7px; margin-bottom: 12px; }',
      '.cute-slime-bar-row { display: grid; grid-template-columns: 62px 1fr 48px; align-items: center; gap: 8px; font-size: 12px; font-weight: 900; }',
      '.cute-slime-track { height: 14px; background: #fffdf7; border: 2px solid #111118; border-radius: 999px; overflow: hidden; }',
      '.cute-slime-fill { height: 100%; width: 100%; transition: width 0.15s ease; }',
      '.cute-fill-xp { background: #a855f7; }',
      '.cute-fill-hp { background: #ff5454; }',
      '.cute-fill-energy { background: #34d399; }',
      '.cute-fill-thirst { background: #1ec8ff; }',
      '.cute-fill-hunger { background: #ffd22e; }',
      '.cute-drag-items { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 10px; }',
      '.cute-draggable-card { display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 8px 6px; border-radius: 14px; border: 2.5px solid #111118; background: #fffdf7; box-shadow: 3px 3px 0 #111118; cursor: grab; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; touch-action: none; font-size: 11px; font-weight: 900; transition: transform 0.12s ease, opacity 0.12s ease; }',
      '.cute-draggable-card.is-dragging { opacity: 0.45; transform: scale(0.94); }',
      '.cute-draggable-card:active { cursor: grabbing; transform: scale(0.97); }',
      '.cute-draggable-card img { width: 40px; height: 40px; object-fit: cover; border-radius: 10px; pointer-events: none; -webkit-user-drag: none; }',
      '.cute-drag-ghost { position: fixed; width: 54px; height: 54px; margin-left: -27px; margin-top: -27px; border-radius: 14px; border: 2.5px solid #111118; background: #fffdf7; box-shadow: 4px 4px 0 #111118; display: flex; align-items: center; justify-content: center; pointer-events: none; z-index: 10050; transform: scale(1.08) rotate(-4deg); }',
      '.cute-drag-ghost img { width: 42px; height: 42px; object-fit: cover; border-radius: 10px; }',
      '.cute-slime-actions { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }',
      '.cute-slime-btn { padding: 9px 10px; border-radius: 14px; border: 2.5px solid #111118; font-size: 12px; font-weight: 900; cursor: pointer; box-shadow: 3px 3px 0 #111118; }',
      '.cute-slime-btn:disabled { opacity: 0.55; cursor: not-allowed; }',
      '.cute-slime-btn:active:not(:disabled) { transform: translate(2px, 2px); box-shadow: 1px 1px 0 #111118; }',
      '.cute-btn-play { background: #ffd22e; color: #111118; }',
      '.cute-btn-rest { background: #c4b5fd; color: #111118; }',
      '.cute-btn-feed { background: #7ce035; color: #111118; }',
      '.cute-btn-drink { background: #1ec8ff; color: #111118; }',
      '.cute-btn-med { background: #ff5454; color: #ffffff; }',
      '.cute-btn-adopt { width: 100%; background: #86efac; color: #111118; }',
      '.hidden { display: none !important; }'
    ].join('\n');
    document.head.appendChild(styleEl);

    const bubble = document.createElement('div');
    bubble.id = 'cuteMascotBubble';
    bubble.className = 'cute-comic-bubble hidden';

    const overlay = document.createElement('div');
    overlay.id = 'cuteSlimePopup';
    overlay.className = 'cute-slime-overlay hidden';
    overlay.innerHTML = [
      '<div class="cute-slime-card">',
      '  <div class="cute-slime-top">',
      '    <h3 id="cutePopupTitle">Mini Game Peliharaan PMR</h3>',
      '    <button type="button" class="cute-slime-close" aria-label="Tutup">&times;</button>',
      '  </div>',
      '  <div id="cuteCustomBox" class="cute-pet-custom-box">',
      '    <div class="cute-pet-custom-grid">',
      '      <label class="cute-pet-custom-field">Nama Peliharaan',
      '        <input type="text" id="cutePetName" maxlength="18" placeholder="Contoh: Mochi">',
      '      </label>',
      '      <label class="cute-pet-custom-field">Jenis Hewan',
      '        <select id="cutePetSpecies">',
      '          <option value="slime">Slime</option>',
      '          <option value="cat">Kucing</option>',
      '          <option value="dog">Anjing</option>',
      '        </select>',
      '      </label>',
      '      <div class="cute-pet-custom-field">Warna',
      '        <div class="cute-color-swatches">',
      '          <input type="color" id="cutePetColor" value="#38bdf8" aria-label="Pilih warna">',
      '          <button type="button" class="cute-swatch-btn" data-color="#38bdf8" style="background:#38bdf8"></button>',
      '          <button type="button" class="cute-swatch-btn" data-color="#f97316" style="background:#f97316"></button>',
      '          <button type="button" class="cute-swatch-btn" data-color="#a855f7" style="background:#a855f7"></button>',
      '          <button type="button" class="cute-swatch-btn" data-color="#22c55e" style="background:#22c55e"></button>',
      '          <button type="button" class="cute-swatch-btn" data-color="#475569" style="background:#475569"></button>',
      '        </div>',
      '      </div>',
      '      <label id="cutePetPatternField" class="cute-pet-custom-field">Corak Kucing / Anjing',
      '        <select id="cutePetPattern">',
      '          <option value="solid">Polos</option>',
      '          <option value="stripes">Belang</option>',
      '          <option value="spots">Totol</option>',
      '          <option value="tuxedo">Tuxedo (Dada Putih)</option>',
      '        </select>',
      '      </label>',
      '    </div>',
      '    <button type="button" id="cuteBtnAdopt" class="cute-slime-btn cute-btn-adopt">Adopsi</button>',
      '  </div>',
      '  <div id="cuteSlimeSickNotice" class="cute-slime-sick-notice hidden">',
      '    Pemberitahuan: Peliharaan sedang sakit! Darah berkurang, beri Obat!',
      '  </div>',
      '  <div id="cuteSlimeStage" class="cute-slime-stage">',
      '    <div id="cuteSlimeBody" class="cute-pet-visual"></div>',
      '    <div><span id="cuteSlimeStatus" class="cute-slime-badge">Siap Diadopsi</span></div>',
      '    <div><p id="cuteSlimeLog" class="cute-slime-log">Pilih nama, jenis, warna, & corak lalu tekan Adopsi.</p></div>',
      '  </div>',
      '  <div id="cuteCarePanel">',
      '    <div class="cute-slime-bars">',
      '      <div class="cute-slime-bar-row"><span>Level</span><div class="cute-slime-track"><div id="cuteBarXp" class="cute-slime-fill cute-fill-xp"></div></div><span id="cuteValXp">Lv.1</span></div>',
      '      <div class="cute-slime-bar-row"><span>Darah</span><div class="cute-slime-track"><div id="cuteBarHp" class="cute-slime-fill cute-fill-hp"></div></div><span id="cuteValHp">100%</span></div>',
      '      <div class="cute-slime-bar-row"><span>Energi</span><div class="cute-slime-track"><div id="cuteBarEnergy" class="cute-slime-fill cute-fill-energy"></div></div><span id="cuteValEnergy">100%</span></div>',
      '      <div class="cute-slime-bar-row"><span>Haus</span><div class="cute-slime-track"><div id="cuteBarThirst" class="cute-slime-fill cute-fill-thirst"></div></div><span id="cuteValThirst">100%</span></div>',
      '      <div class="cute-slime-bar-row"><span>Lapar</span><div class="cute-slime-track"><div id="cuteBarHunger" class="cute-slime-fill cute-fill-hunger"></div></div><span id="cuteValHunger">100%</span></div>',
      '    </div>',
      '    <div class="cute-drag-items">',
      '      <div class="cute-draggable-card" draggable="true" data-care-type="food"><img src="' + ITEM_ASSETS.food + '" alt="Makanan"><span>Makan</span></div>',
      '      <div class="cute-draggable-card" draggable="true" data-care-type="drink"><img src="' + ITEM_ASSETS.drink + '" alt="Minuman"><span>Minum</span></div>',
      '      <div class="cute-draggable-card" draggable="true" data-care-type="medicine"><img src="' + ITEM_ASSETS.medicine + '" alt="Obat"><span>Obat</span></div>',
      '    </div>',
      '    <div class="cute-slime-actions">',
      '      <button type="button" id="cuteBtnPlay" class="cute-slime-btn cute-btn-play">Ajak Main</button>',
      '      <button type="button" id="cuteBtnRest" class="cute-slime-btn cute-btn-rest">Tidur</button>',
      '      <button type="button" id="cuteBtnFeed" class="cute-slime-btn cute-btn-feed">Kasih Makan</button>',
      '      <button type="button" id="cuteBtnDrink" class="cute-slime-btn cute-btn-drink">Kasih Minum</button>',
      '      <button type="button" id="cuteBtnMed" class="cute-slime-btn cute-btn-med" style="grid-column: 1 / -1;">Kasih Obat</button>',
      '    </div>',
      '  </div>',
      '</div>'
    ].join('');

    document.body.append(bubble, overlay);

    const closeBtn = overlay.querySelector('.cute-slime-close');
    closeBtn.addEventListener('click', function () {
      closeSlimeGamePopup();
    });
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeSlimeGamePopup();
    });

    petRefs = {
      bubble: bubble,
      overlay: overlay,
      popupTitle: overlay.querySelector('#cutePopupTitle'),
      customBox: overlay.querySelector('#cuteCustomBox'),
      carePanel: overlay.querySelector('#cuteCarePanel'),
      nameInput: overlay.querySelector('#cutePetName'),
      speciesSelect: overlay.querySelector('#cutePetSpecies'),
      colorInput: overlay.querySelector('#cutePetColor'),
      swatchButtons: Array.from(overlay.querySelectorAll('.cute-swatch-btn')),
      patternField: overlay.querySelector('#cutePetPatternField'),
      patternSelect: overlay.querySelector('#cutePetPattern'),
      sickNotice: overlay.querySelector('#cuteSlimeSickNotice'),
      stage: overlay.querySelector('#cuteSlimeStage'),
      slimeBody: overlay.querySelector('#cuteSlimeBody'),
      statusBadge: overlay.querySelector('#cuteSlimeStatus'),
      logText: overlay.querySelector('#cuteSlimeLog'),
      barXp: overlay.querySelector('#cuteBarXp'),
      barHp: overlay.querySelector('#cuteBarHp'),
      barEnergy: overlay.querySelector('#cuteBarEnergy'),
      barThirst: overlay.querySelector('#cuteBarThirst'),
      barHunger: overlay.querySelector('#cuteBarHunger'),
      valXp: overlay.querySelector('#cuteValXp'),
      valHp: overlay.querySelector('#cuteValHp'),
      valEnergy: overlay.querySelector('#cuteValEnergy'),
      valThirst: overlay.querySelector('#cuteValThirst'),
      valHunger: overlay.querySelector('#cuteValHunger'),
      btnPlay: overlay.querySelector('#cuteBtnPlay'),
      btnRest: overlay.querySelector('#cuteBtnRest'),
      btnFeed: overlay.querySelector('#cuteBtnFeed'),
      btnDrink: overlay.querySelector('#cuteBtnDrink'),
      btnMed: overlay.querySelector('#cuteBtnMed'),
      btnAdopt: overlay.querySelector('#cuteBtnAdopt')
    };

    const canCustomize = function () {
      return petState.dead || !petState.adopted;
    };

    petRefs.nameInput.addEventListener('input', function () {
      if (!canCustomize()) return;
      petState.name = petRefs.nameInput.value;
      savePetState();
    });

    petRefs.speciesSelect.addEventListener('change', function () {
      if (!canCustomize()) return;
      petState.species = petRefs.speciesSelect.value;
      renderPetUI();
    });

    petRefs.colorInput.addEventListener('input', function () {
      if (!canCustomize()) return;
      petState.color = petRefs.colorInput.value;
      renderPetUI();
    });

    petRefs.swatchButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!canCustomize()) return;
        petState.color = btn.getAttribute('data-color');
        renderPetUI();
      });
    });

    petRefs.patternSelect.addEventListener('change', function () {
      if (!canCustomize()) return;
      petState.pattern = petRefs.patternSelect.value;
      renderPetUI();
    });

    petRefs.btnAdopt.addEventListener('click', function () {
      confirmAdoptPet();
    });

    overlay.querySelectorAll('.cute-draggable-card').forEach(function (card) {
      const careType = card.dataset.careType;

      card.addEventListener('dragstart', function (e) {
        if (!petState.adopted || petState.dead || (petState.resting && careType !== 'medicine')) {
          e.preventDefault();
          return;
        }
        draggedItemType = careType;
        card.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', careType);
        }
      });

      card.addEventListener('dragend', function () {
        draggedItemType = null;
        card.classList.remove('is-dragging');
        petRefs.stage.classList.remove('drag-over');
      });

      card.addEventListener('touchstart', function (e) {
        if (!petState.adopted || petState.dead || (petState.resting && careType !== 'medicine')) return;
        const touch = e.touches && e.touches[0];
        if (!touch) return;
        if (e.cancelable) e.preventDefault();
        draggedItemType = careType;
        card.classList.add('is-dragging');
        createDragGhost(card, touch.clientX, touch.clientY);
      }, { passive: false });

      card.addEventListener('touchmove', function (e) {
        if (!draggedItemType || !petState.adopted || petState.dead) return;
        if (e.cancelable) e.preventDefault();
        const touch = e.touches && e.touches[0];
        if (!touch) return;
        moveDragGhost(touch.clientX, touch.clientY);
        const target = document.elementFromPoint(touch.clientX, touch.clientY);
        const overStage = Boolean(target && (target === petRefs.stage || petRefs.stage.contains(target)));
        petRefs.stage.classList.toggle('drag-over', overStage);
      }, { passive: false });

      card.addEventListener('touchend', function (e) {
        const touch = e.changedTouches && e.changedTouches[0];
        if (touch && draggedItemType && petState.adopted && !petState.dead) {
          const target = document.elementFromPoint(touch.clientX, touch.clientY);
          if (target && (target === petRefs.stage || petRefs.stage.contains(target))) {
            applyCareAction(draggedItemType);
          }
        }
        draggedItemType = null;
        card.classList.remove('is-dragging');
        removeDragGhost();
        petRefs.stage.classList.remove('drag-over');
      });

      card.addEventListener('touchcancel', function () {
        draggedItemType = null;
        card.classList.remove('is-dragging');
        removeDragGhost();
        petRefs.stage.classList.remove('drag-over');
      });
    });

    petRefs.stage.addEventListener('dragover', function (e) {
      if (!petState.adopted || petState.dead) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
      petRefs.stage.classList.add('drag-over');
    });

    petRefs.stage.addEventListener('dragleave', function () {
      petRefs.stage.classList.remove('drag-over');
    });

    petRefs.stage.addEventListener('drop', function (e) {
      if (!petState.adopted || petState.dead) return;
      e.preventDefault();
      petRefs.stage.classList.remove('drag-over');
      const droppedType = (e.dataTransfer && e.dataTransfer.getData('text/plain')) || draggedItemType;
      draggedItemType = null;
      removeDragGhost();
      if (droppedType) {
        applyCareAction(droppedType);
      }
    });

    petRefs.btnPlay.addEventListener('click', function () {
      applyCareAction('play');
    });
    petRefs.btnRest.addEventListener('click', function () {
      applyCareAction('rest');
    });
    petRefs.btnFeed.addEventListener('click', function () {
      applyCareAction('food');
    });
    petRefs.btnDrink.addEventListener('click', function () {
      applyCareAction('drink');
    });
    petRefs.btnMed.addEventListener('click', function () {
      applyCareAction('medicine');
    });

    renderPetUI();
    return petRefs;
  }

  function positionComicBubbleNearMascot(bubbleEl, anchorEl) {
    if (!bubbleEl) return;
    if (!anchorEl) {
      bubbleEl.style.bottom = '24px';
      bubbleEl.style.right = '24px';
      bubbleEl.style.left = 'auto';
      bubbleEl.style.top = 'auto';
      return;
    }

    const rect = anchorEl.getBoundingClientRect();
    const bubbleWidth = 250;
    const leftPos = Math.max(12, Math.min(window.innerWidth - bubbleWidth - 12, rect.right - bubbleWidth + 10));
    const topPos = Math.max(12, rect.top - 78);

    bubbleEl.style.left = leftPos + 'px';
    bubbleEl.style.top = topPos + 'px';
    bubbleEl.style.right = 'auto';
    bubbleEl.style.bottom = 'auto';
  }

  function showBubbleText(message, anchorEl) {
    const refs = ensureSlimePopupUI();
    const targetAnchor = anchorEl || document.querySelector('.cute-mascot-box');

    const extraTag = petState.dead
      ? ` [${petState.name} MATI! Klik 2x adopsi ulang!]`
      : (!petState.adopted
        ? ' [Belum diadopsi! Klik 2x untuk adopsi!]'
        : (petState.resting
          ? ` [${petState.name} TIDUR (${petState.energy}%)]`
          : (petState.sick ? ` [${petState.name} SAKIT! Klik 2x kasih obat!]` : '')));

    refs.bubble.textContent = message + extraTag;
    refs.bubble.classList.toggle('is-sick-comic', Boolean(petState.sick || petState.dead));
    refs.bubble.classList.remove('hidden');
    positionComicBubbleNearMascot(refs.bubble, targetAnchor);

    clearTimeout(bubbleHideTimer);
    bubbleHideTimer = setTimeout(function () {
      refs.bubble.classList.add('hidden');
    }, 3400);
  }

  function openSlimeGamePopup() {
    syncRealtimeStats();
    const refs = ensureSlimePopupUI();
    refs.bubble.classList.add('hidden');
    refs.overlay.classList.remove('hidden');
    setBackgroundScrollLocked(true);
    renderPetUI();
  }

  function renderPetUI() {
    petState.hp = clampStat(petState.hp);
    petState.energy = clampStat(petState.energy);
    petState.thirst = clampStat(petState.thirst);
    petState.hunger = clampStat(petState.hunger);
    petState.level = Math.max(1, Number(petState.level) || 1);
    petState.xp = Math.max(0, Number(petState.xp) || 0);

    if (petState.adopted && petState.hunger <= 0) {
      petState.hunger = 0;
      killPet('hunger');
    }

    const isDead = Boolean(petState.dead);
    const isAdoptedActive = Boolean(petState.adopted) && !isDead;
    const isResting = isAdoptedActive && Boolean(petState.resting);
    const isSick = isAdoptedActive && !isResting && Boolean(petState.sick) && petState.hp > 0;
    const belowHalf = isAdoptedActive && !isResting && (petState.hunger < 50 || petState.thirst < 50);
    const svgHtml = renderPetSvgMarkup();

    const homeSlime = document.getElementById('homeSlimePet');
    if (homeSlime) {
      homeSlime.innerHTML = svgHtml;
      homeSlime.classList.toggle('resting', isResting);
      homeSlime.classList.toggle('sick', isSick);
      homeSlime.classList.toggle('dead', isDead);
    }

    if (petRefs) {
      petRefs.popupTitle.textContent = `Pet ${petState.name} • Lv.${petState.level}`;
      if (document.activeElement !== petRefs.nameInput) {
        petRefs.nameInput.value = petState.name;
      }
      petRefs.speciesSelect.value = petState.species;
      petRefs.colorInput.value = petState.color;
      petRefs.patternSelect.value = petState.pattern;

      const supportsPattern = petState.species === 'cat' || petState.species === 'dog';
      petRefs.patternField.classList.toggle('hidden', !supportsPattern);

      petRefs.customBox.classList.toggle('hidden', isAdoptedActive);
      petRefs.carePanel.classList.toggle('hidden', !isAdoptedActive);
      petRefs.btnAdopt.textContent = isDead ? 'Adopsi Ulang' : 'Adopsi';

      const xpNeeded = getXpNeeded(petState.level);
      const xpPercent = Math.min(100, Math.round((petState.xp / xpNeeded) * 100));

      petRefs.barXp.style.width = xpPercent + '%';
      petRefs.barHp.style.setProperty('width', petState.hp + '%', 'important');
      petRefs.barEnergy.style.setProperty('width', petState.energy + '%', 'important');
      petRefs.barThirst.style.setProperty('width', petState.thirst + '%', 'important');
      petRefs.barHunger.style.setProperty('width', petState.hunger + '%', 'important');

      petRefs.valXp.textContent = `Lv.${petState.level}`;
      petRefs.valHp.textContent = petState.hp + '%';
      petRefs.valEnergy.textContent = petState.energy + '%';
      petRefs.valThirst.textContent = petState.thirst + '%';
      petRefs.valHunger.textContent = petState.hunger + '%';

      petRefs.slimeBody.innerHTML = svgHtml;
      petRefs.slimeBody.classList.toggle('resting', isResting);
      petRefs.slimeBody.classList.toggle('sick', isSick);
      petRefs.slimeBody.classList.toggle('dead', isDead);

      petRefs.btnPlay.disabled = isResting || petState.energy < 14;
      petRefs.btnRest.textContent = isResting ? 'Bangun' : 'Tidur';
      petRefs.btnFeed.disabled = isResting || petState.hunger >= 100;
      petRefs.btnDrink.disabled = isResting || petState.thirst >= 100;

      if (isDead) {
        const reasonLabel = petState.deathReason === 'overdose'
          ? 'overdosis obat'
          : 'tidak diberi makan';
        petRefs.sickNotice.classList.remove('hidden');
        petRefs.sickNotice.textContent = `Pemberitahuan: ${petState.name} mati karena ${reasonLabel}!`;
        petRefs.statusBadge.textContent = `${petState.name} • Lv.${petState.level} • Mati`;
      } else if (!isAdoptedActive) {
        petRefs.sickNotice.classList.add('hidden');
        petRefs.statusBadge.textContent = `Siap Diadopsi`;
      } else if (petState.hp <= 0) {
        petRefs.sickNotice.classList.remove('hidden');
        petRefs.sickNotice.textContent = `Pemberitahuan: Darah ${petState.name} habis! Segera beri Obat!`;
        petRefs.statusBadge.textContent = `${petState.name} • Lv.${petState.level} • Kritis`;
      } else if (isResting) {
        petRefs.sickNotice.classList.add('hidden');
        petRefs.statusBadge.textContent = `${petState.name} • Lv.${petState.level} • Tidur`;
      } else if (isSick) {
        petRefs.sickNotice.classList.remove('hidden');
        petRefs.sickNotice.textContent = `Pemberitahuan: ${petState.name} sedang sakit! Darah berkurang, beri Obat!`;
        petRefs.statusBadge.textContent = `${petState.name} • Lv.${petState.level} • Sakit`;
      } else if (belowHalf) {
        petRefs.sickNotice.classList.add('hidden');
        petRefs.statusBadge.textContent = `${petState.name} • Lv.${petState.level} • Keringat & Haus/Lapar`;
      } else {
        petRefs.sickNotice.classList.add('hidden');
        petRefs.statusBadge.textContent = `${petState.name} • Lv.${petState.level} (${petState.xp}/${xpNeeded} XP)`;
      }
    }

    savePetState();
  }

  function bindMascotInteractions(mascotBox) {
    if (mascotBox.dataset.slimeBound) return;
    mascotBox.dataset.slimeBound = '1';
    mascotBox.title = 'Klik 1x teks komik, klik 2x mini game Peliharaan!';

    mascotBox.addEventListener('click', function () {
      mascotBox.classList.remove('wiggle-active');
      void mascotBox.offsetWidth;
      mascotBox.classList.add('wiggle-active');

      clearTimeout(singleClickTimer);
      singleClickTimer = setTimeout(function () {
        const quotes = getQuotes();
        const quote = quotes[petState.quoteIndex % quotes.length];
        petState.quoteIndex += 1;
        savePetState();
        showBubbleText(quote, mascotBox);
      }, 220);
    });

    mascotBox.addEventListener('dblclick', function () {
      clearTimeout(singleClickTimer);
      openSlimeGamePopup();
    });
  }

  function injectCuteCharacters() {
    const heroCard = document.querySelector('.hero-card');
    if (heroCard && !heroCard.querySelector('.cute-mascot-box')) {
      const heading = heroCard.querySelector('h2');
      const desc = heroCard.querySelector('p');

      const topRow = document.createElement('div');
      topRow.className = 'hero-top-row';

      const textCol = document.createElement('div');
      textCol.className = 'hero-text-col';

      const pill = document.createElement('span');
      pill.className = 'cute-pill-tag';
      textCol.appendChild(pill);

      if (heading) textCol.appendChild(heading);
      if (desc) textCol.appendChild(desc);

      const mascotBox = document.createElement('div');
      mascotBox.className = 'cute-mascot-box';
      mascotBox.innerHTML = MASCOTS.mochi;
      bindMascotInteractions(mascotBox);

      topRow.appendChild(textCol);
      topRow.appendChild(mascotBox);
      heroCard.prepend(topRow);
      renderPetUI();
    } else if (heroCard) {
      const existingMascot = heroCard.querySelector('.cute-mascot-box');
      if (existingMascot) bindMascotInteractions(existingMascot);
    }

    const scheduleIcons = document.querySelectorAll('.scheduleicon'); // tidak di gunakan menghilangkan - di antara e dan i
    scheduleIcons.forEach(function (iconEl, idx) {
      if (!iconEl.dataset.cuteDone) {
        iconEl.dataset.cuteDone = '1';
        iconEl.innerHTML = idx === 0 ? MASCOTS.koko : MASCOTS.pipo;
      }
    });

    const statBoxes = document.querySelectorAll('.statbox'); // tidak di gunakan menghilangkan - antara t dan b
    statBoxes.forEach(function (box, idx) {
      if (!box.querySelector('.cute-stat-mascot')) {
        const badge = document.createElement('div');
        badge.className = 'cute-stat-mascot';
        badge.style.cssText = 'display:flex;justify-content:center;margin-bottom:6px;animation:cuteBob 3s ease-in-out infinite;';
        badge.innerHTML = idx === 0 ? MASCOTS.mimi : MASCOTS.pipo;
        box.prepend(badge);
      }
    });
  }

  setInterval(function () {
    syncRealtimeStats();
    renderPetUI();
  }, 15000);

  setInterval(function () {
    syncRealtimeStats();
    if (petState.adopted && !petState.dead && !petState.resting && !petState.sick && Math.random() < REALTIME_CONFIG.randomSickChance) {
      petState.sick = true;
      petState.lastUpdated = Date.now();
      showBubbleText(`UHUK! ${petState.name} mendadak sakit!`);
      renderPetUI();
    }
  }, REALTIME_CONFIG.randomSickCheckMs);

  document.addEventListener('DOMContentLoaded', function () {
    syncRealtimeStats();
    injectCuteCharacters();
    ensureSlimePopupUI();
    renderPetUI();
  });

  const observer = new MutationObserver(function (mutations) {
    for (let i = 0; i < mutations.length; i++) {
      const target = mutations[i].target;
      if (target && (target.id === 'cuteSlimePopup' || target.id === 'cuteMascotBubble' || (target.closest && target.closest('#cuteSlimePopup')))) {
        return;
      }
    }
    injectCuteCharacters();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
})();