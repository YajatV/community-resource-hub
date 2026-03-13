/* ═══════════════════════════════════════════════════════
   ConnectHBG — Community Resource Hub
   app.js — Full Application Logic
═══════════════════════════════════════════════════════ */

'use strict';

// ─── State ───────────────────────────────────────────
let currentView = 'grid';
let filteredResources = [...RESOURCES];
let carouselIndex = 0;
let carouselTotal = 0;
let carouselTimer = null;
let mapInstance = null;
let mapMarkers = [];
let currentEventFilter = 'all';
let currentCalView = 'list';
let pendingReviews = {}; // resourceId -> {rating, text}[]
let submissionQueue = [];
let ttsEnabled = false;
let currentUser = localStorage.getItem('crh_user') || null;
let announcementIndex = 0;

// ─── Init ─────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  AOS.init({ duration: 700, easing: 'ease-out-cubic', once: true, offset: 40 });
  lucide.createIcons();

  initNavbar();
  initAnnouncement();
  initDashboard();
  initCarousel();
  initDirectory();
  initCalendar();
  initStories();
  initForm();
  initCompare();
  initCharts();
  initSearch();
  animateStats();
  updateUserUI();
});

/* ═══════════════════════════════════════════════════════
   NAVBAR
═══════════════════════════════════════════════════════ */
function initNavbar() {
  window.addEventListener('scroll', () => {
    const nav = document.getElementById('navbar');
    nav.classList.toggle('scrolled', window.scrollY > 20);
  });
}

function toggleMobileMenu() {
  const menu = document.getElementById('mobile-menu');
  const btn = document.getElementById('mobile-menu-btn');
  const isOpen = !menu.classList.contains('hidden');
  menu.classList.toggle('hidden');
  btn.setAttribute('aria-expanded', String(!isOpen));
}

function toggleDark() {
  document.documentElement.classList.toggle('dark-mode');
  const icon = document.getElementById('dark-icon');
  const isDark = document.documentElement.classList.contains('dark-mode');
  icon.setAttribute('data-lucide', isDark ? 'sun' : 'moon');
  lucide.createIcons();
}

/* ═══════════════════════════════════════════════════════
   ACCESSIBILITY
═══════════════════════════════════════════════════════ */
let fontSize = 16;

function increaseFontSize() {
  fontSize = Math.min(fontSize + 2, 24);
  document.documentElement.style.setProperty('--font-size-base', fontSize + 'px');
  document.documentElement.style.fontSize = fontSize + 'px';
  showToast('Text size increased');
}

function decreaseFontSize() {
  fontSize = Math.max(fontSize - 2, 12);
  document.documentElement.style.setProperty('--font-size-base', fontSize + 'px');
  document.documentElement.style.fontSize = fontSize + 'px';
  showToast('Text size decreased');
}

function toggleHighContrast() {
  document.body.classList.toggle('high-contrast');
  const btn = document.getElementById('btn-contrast');
  const isOn = document.body.classList.contains('high-contrast');
  btn.setAttribute('aria-pressed', String(isOn));
  showToast(isOn ? 'High contrast enabled' : 'High contrast disabled');
}

function toggleTTS() {
  ttsEnabled = !ttsEnabled;
  const btn = document.getElementById('btn-tts');
  btn.setAttribute('aria-pressed', String(ttsEnabled));
  showToast(ttsEnabled ? 'Text-to-speech enabled — hover over cards' : 'Text-to-speech disabled');

  if (ttsEnabled) {
    document.querySelectorAll('.resource-card, .event-card, .story-card').forEach(card => {
      card.addEventListener('mouseenter', handleTTSHover);
    });
  } else {
    document.querySelectorAll('.resource-card, .event-card, .story-card').forEach(card => {
      card.removeEventListener('mouseenter', handleTTSHover);
    });
    window.speechSynthesis && window.speechSynthesis.cancel();
  }
}

function handleTTSHover(e) {
  if (!ttsEnabled) return;
  const title = e.currentTarget.querySelector('h3, .card-name, .event-title, .story-title');
  const desc = e.currentTarget.querySelector('.card-desc, .event-desc, .story-excerpt');
  if (!title) return;
  const text = `${title.textContent}. ${desc ? desc.textContent : ''}`;
  if (window.speechSynthesis) {
    window.speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(text.substring(0, 200));
    utt.rate = 1.1;
    window.speechSynthesis.speak(utt);
  }
}

/* ═══════════════════════════════════════════════════════
   VOICE SEARCH
═══════════════════════════════════════════════════════ */
function startVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) { showToast('Voice search not supported in this browser'); return; }

  const recognition = new SpeechRecognition();
  const btn = document.getElementById('voice-btn');
  btn.classList.add('listening');
  recognition.lang = 'en-US';

  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    const heroSearch = document.getElementById('hero-search');
    const dirSearch = document.getElementById('dir-search');
    heroSearch.value = transcript;
    dirSearch.value = transcript;
    applyFilters();
    jumpToDirectory();
    showToast(`Searching for: "${transcript}"`);
  };
  recognition.onerror = () => { btn.classList.remove('listening'); showToast('Voice search error'); };
  recognition.onend = () => btn.classList.remove('listening');
  recognition.start();
}

/* ═══════════════════════════════════════════════════════
   LOGIN / AUTH
═══════════════════════════════════════════════════════ */
function openLoginModal() {
  if (currentUser) {
    if (confirm(`Signed in as ${currentUser}. Sign out?`)) {
      currentUser = null;
      localStorage.removeItem('crh_user');
      updateUserUI();
      showToast('Signed out');
    }
    return;
  }
  document.getElementById('login-modal').classList.remove('hidden');
  document.getElementById('login-username').focus();
}

function closeLoginModal(e) {
  if (!e || e.target === document.getElementById('login-modal')) {
    document.getElementById('login-modal').classList.add('hidden');
  }
}

function submitLogin() {
  const user = document.getElementById('login-username').value.trim();
  const pass = document.getElementById('login-password').value;
  if (!user || !pass) { showToast('Please enter username and password'); return; }
  currentUser = user;
  localStorage.setItem('crh_user', user);
  document.getElementById('login-modal').classList.add('hidden');
  updateUserUI();
  showToast(`Welcome back, ${user}!`);
}

function updateUserUI() {
  const btn = document.querySelector('.btn-primary-sm');
  if (!btn) return;
  if (currentUser) {
    btn.innerHTML = `<span data-lucide="user-check" class="w-4 h-4"></span> ${currentUser}`;
  } else {
    btn.innerHTML = `<span data-lucide="user" class="w-4 h-4"></span> Sign In`;
  }
  lucide.createIcons();
}

/* ═══════════════════════════════════════════════════════
   ANNOUNCEMENT BANNER
═══════════════════════════════════════════════════════ */
function initAnnouncement() {
  const el = document.getElementById('announcement-text');
  if (!el || !ANNOUNCEMENTS.length) return;

  function showNext() {
    const a = ANNOUNCEMENTS[announcementIndex % ANNOUNCEMENTS.length];
    el.textContent = a.text;
    announcementIndex++;
  }
  showNext();
  setInterval(showNext, 6000);
}

/* ═══════════════════════════════════════════════════════
   STAT COUNTER ANIMATION
═══════════════════════════════════════════════════════ */
function animateStats() {
  const statNumbers = document.querySelectorAll('.stat-number[data-target]');

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      const target = parseInt(el.dataset.target, 10);
      const duration = 1800;
      const start = performance.now();

      function update(now) {
        const progress = Math.min((now - start) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 4);
        el.textContent = Math.round(eased * target).toLocaleString();
        if (progress < 1) requestAnimationFrame(update);
      }
      requestAnimationFrame(update);
      observer.unobserve(el);
    });
  }, { threshold: 0.5 });

  statNumbers.forEach(el => observer.observe(el));
}

/* ═══════════════════════════════════════════════════════
   HERO SEARCH
═══════════════════════════════════════════════════════ */
function initSearch() {
  const input = document.getElementById('hero-search');
  const dropdown = document.getElementById('hero-autocomplete');
  let debounce = null;

  input.addEventListener('input', (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const q = e.target.value.trim().toLowerCase();
      if (q.length < 2) { dropdown.classList.add('hidden'); return; }

      const matches = RESOURCES.filter(r =>
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.tags.some(t => t.toLowerCase().includes(q))
      ).slice(0, 6);

      if (!matches.length) { dropdown.classList.add('hidden'); return; }

      dropdown.innerHTML = matches.map(r => `
        <div class="autocomplete-item" role="option" tabindex="0"
          onclick="selectAutocomplete('${r.name}', '${r.category}')"
          onkeydown="if(event.key==='Enter') selectAutocomplete('${r.name}', '${r.category}')">
          <span>${highlightMatch(r.name, q)}</span>
          <span class="ac-cat">${r.category}</span>
        </div>
      `).join('');
      dropdown.classList.remove('hidden');
    }, 180);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { jumpToDirectory(); dropdown.classList.add('hidden'); }
    if (e.key === 'Escape') dropdown.classList.add('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!input.contains(e.target) && !dropdown.contains(e.target)) {
      dropdown.classList.add('hidden');
    }
  });

  // Mirror to dir search
  input.addEventListener('input', () => {
    const dirSearch = document.getElementById('dir-search');
    if (dirSearch) dirSearch.value = input.value;
  });

  // Dir search
  const dirInput = document.getElementById('dir-search');
  if (dirInput) {
    let dirDebounce = null;
    dirInput.addEventListener('input', () => {
      clearTimeout(dirDebounce);
      dirDebounce = setTimeout(applyFilters, 220);
    });
  }
}

function highlightMatch(text, query) {
  const re = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
  return text.replace(re, '<mark style="background:rgba(20,184,166,.2);color:inherit;border-radius:2px">$1</mark>');
}

function selectAutocomplete(name, category) {
  document.getElementById('hero-search').value = name;
  document.getElementById('dir-search').value = name;
  document.getElementById('hero-autocomplete').classList.add('hidden');
  applyFilters();
  jumpToDirectory();
}

function jumpToDirectory() {
  const dir = document.getElementById('directory');
  const q = document.getElementById('hero-search').value;
  if (q) document.getElementById('dir-search').value = q;
  applyFilters();
  dir.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function filterByCategory(cat) {
  document.getElementById('filter-category').value = cat;
  applyFilters();
  jumpToDirectory();
}

/* ═══════════════════════════════════════════════════════
   DAILY DASHBOARD
═══════════════════════════════════════════════════════ */
function initDashboard() {
  renderTodayEvents();
  renderAnnouncements();
  renderTrending();
}

function renderTodayEvents() {
  const el = document.getElementById('today-events-list');
  if (!el) return;
  // Show next 3 upcoming events
  const upcoming = EVENTS.slice(0, 3);
  el.innerHTML = upcoming.map(ev => {
    const d = new Date(ev.date);
    const month = d.toLocaleString('default', { month: 'short' });
    const day = d.getDate();
    return `
      <div class="dash-event-item">
        <div class="dash-event-dot"></div>
        <div>
          <p class="dash-event-title">${ev.title}</p>
          <p class="dash-event-meta">${month} ${day} · ${ev.time}</p>
        </div>
      </div>`;
  }).join('');
}

function renderAnnouncements() {
  const el = document.getElementById('announcements-list');
  if (!el) return;
  el.innerHTML = ANNOUNCEMENTS.map(a => `
    <div class="announce-item">
      ${a.urgent ? '<span class="announce-urgent">URGENT</span>' : ''}
      <p class="announce-text">${a.text}</p>
      <p class="announce-date">${a.date}</p>
    </div>`).join('');
}

function renderTrending() {
  const el = document.getElementById('trending-list');
  if (!el) return;
  const top = [...RESOURCES].sort((a, b) => b.reviews - a.reviews).slice(0, 3);
  el.innerHTML = top.map((r, i) => `
    <div class="dash-event-item" style="cursor:pointer" onclick="openResourceModal(${r.id})">
      <div style="width:24px;height:24px;border-radius:8px;background:rgba(249,115,22,.1);color:#EA580C;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;flex-shrink:0">${i + 1}</div>
      <div>
        <p class="dash-event-title">${r.name}</p>
        <p class="dash-event-meta">⭐ ${r.rating} · ${r.reviews} reviews</p>
      </div>
    </div>`).join('');
}

/* ═══════════════════════════════════════════════════════
   CAROUSEL
═══════════════════════════════════════════════════════ */
function initCarousel() {
  const featured = RESOURCES.filter(r => r.featured);
  const track = document.getElementById('carousel-track');
  const dotsEl = document.getElementById('carousel-dots');
  carouselTotal = featured.length;

  track.innerHTML = featured.map(r => `
    <div class="carousel-slide" role="listitem" aria-label="${r.name}">
      <img src="${r.image}" alt="${r.name}" loading="lazy" />
      <div class="carousel-overlay">
        <div class="carousel-content">
          <span class="carousel-cat">${r.category}</span>
          <h3 class="carousel-title">${r.name}</h3>
          ${r.story ? `<p class="carousel-story">${r.story}</p>` : ''}
          <button class="btn-carousel-detail" onclick="openResourceModal(${r.id})">
            View Details
            <span data-lucide="arrow-right" class="w-4 h-4"></span>
          </button>
        </div>
      </div>
    </div>`).join('');

  dotsEl.innerHTML = featured.map((_, i) => `
    <button class="carousel-dot ${i === 0 ? 'active' : ''}"
      onclick="goToSlide(${i})" role="tab"
      aria-label="Slide ${i + 1}" aria-selected="${i === 0}"></button>`).join('');

  lucide.createIcons();
  startCarouselAuto();

  // Touch/swipe
  let startX = 0;
  track.addEventListener('touchstart', e => { startX = e.touches[0].clientX; });
  track.addEventListener('touchend', e => {
    const diff = startX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) diff > 0 ? carouselNext() : carouselPrev();
  });
}

function goToSlide(i) {
  carouselIndex = i;
  document.getElementById('carousel-track').style.transform = `translateX(-${i * 100}%)`;
  document.querySelectorAll('.carousel-dot').forEach((d, idx) => {
    d.classList.toggle('active', idx === i);
    d.setAttribute('aria-selected', String(idx === i));
  });
  restartCarouselAuto();
}

function carouselNext() { goToSlide((carouselIndex + 1) % carouselTotal); }
function carouselPrev() { goToSlide((carouselIndex - 1 + carouselTotal) % carouselTotal); }

function startCarouselAuto() {
  carouselTimer = setInterval(carouselNext, 5000);
}
function restartCarouselAuto() {
  clearInterval(carouselTimer);
  startCarouselAuto();
}

/* ═══════════════════════════════════════════════════════
   RESOURCE DIRECTORY
═══════════════════════════════════════════════════════ */
function initDirectory() {
  filteredResources = [...RESOURCES];
  renderGrid();
}

function applyFilters() {
  const q = (document.getElementById('dir-search')?.value || '').trim().toLowerCase();
  const category = document.getElementById('filter-category')?.value || '';
  const cost = document.getElementById('filter-cost')?.value || '';
  const age = document.getElementById('filter-age')?.value || '';
  const availability = document.getElementById('filter-availability')?.value || '';
  const sort = document.getElementById('filter-sort')?.value || 'rating';

  filteredResources = RESOURCES.filter(r => {
    const matchQ = !q || r.name.toLowerCase().includes(q) ||
      r.description.toLowerCase().includes(q) ||
      r.category.toLowerCase().includes(q) ||
      r.tags.some(t => t.toLowerCase().includes(q));
    const matchCat = !category || r.category === category;
    const matchCost = !cost || r.cost === cost;
    const matchAge = !age || r.ageGroup === age || r.ageGroup === 'all';
    const matchAv = !availability || r.availability === availability || r.availability === 'always';
    return matchQ && matchCat && matchCost && matchAge && matchAv;
  });

  // Sort
  filteredResources.sort((a, b) => {
    if (sort === 'rating') return b.rating - a.rating;
    if (sort === 'reviews') return b.reviews - a.reviews;
    if (sort === 'name') return a.name.localeCompare(b.name);
    return 0;
  });

  updateResultCount();
  updateActiveFilters(category, cost, age, availability);

  if (currentView === 'grid') renderGrid();
  else if (currentView === 'list') renderList();
  else if (currentView === 'map') updateMapMarkers();
}

function clearFilters() {
  document.getElementById('dir-search').value = '';
  document.getElementById('hero-search').value = '';
  document.getElementById('filter-category').value = '';
  document.getElementById('filter-cost').value = '';
  document.getElementById('filter-age').value = '';
  document.getElementById('filter-availability').value = '';
  document.getElementById('filter-sort').value = 'rating';
  applyFilters();
  showToast('Filters cleared');
}

function updateResultCount() {
  const el = document.getElementById('result-count');
  if (el) el.textContent = `${filteredResources.length} resource${filteredResources.length !== 1 ? 's' : ''} found`;
  const noResults = document.getElementById('no-results');
  if (noResults) noResults.classList.toggle('hidden', filteredResources.length > 0);
}

function updateActiveFilters(category, cost, age, availability) {
  const el = document.getElementById('active-filters');
  if (!el) return;
  const chips = [];
  if (category) chips.push({ label: `Category: ${category}`, field: 'filter-category' });
  if (cost)     chips.push({ label: `Cost: ${cost}`,         field: 'filter-cost' });
  if (age)      chips.push({ label: `Age: ${age}`,           field: 'filter-age' });
  if (availability) chips.push({ label: `Availability: ${availability}`, field: 'filter-availability' });

  el.classList.toggle('hidden', chips.length === 0);
  el.innerHTML = chips.map(c => `
    <span class="active-chip">
      ${c.label}
      <button onclick="clearFilterChip('${c.field}')" aria-label="Remove filter ${c.label}" style="display:flex;align-items:center">
        <span data-lucide="x" class="w-3 h-3"></span>
      </button>
    </span>`).join('');
  lucide.createIcons();
}

function clearFilterChip(field) {
  const el = document.getElementById(field);
  if (el) el.value = '';
  applyFilters();
}

function setView(view) {
  currentView = view;
  const grid = document.getElementById('resource-grid');
  const list = document.getElementById('resource-list');
  const map = document.getElementById('map-container');

  grid.classList.add('hidden');
  list.classList.add('hidden');
  map.classList.add('hidden');

  document.getElementById('view-grid-btn').classList.remove('active');
  document.getElementById('view-list-btn').classList.remove('active');
  document.getElementById('view-map-btn').classList.remove('active');

  document.getElementById(`view-${view}-btn`).classList.add('active');
  document.getElementById(`view-${view}-btn`).setAttribute('aria-pressed', 'true');

  if (view === 'grid') { grid.classList.remove('hidden'); renderGrid(); }
  if (view === 'list') { list.classList.remove('hidden'); renderList(); }
  if (view === 'map') { map.classList.remove('hidden'); initMap(); }
}

/* ── Grid Render ── */
function renderGrid() {
  const grid = document.getElementById('resource-grid');
  if (!grid) return;

  if (!filteredResources.length) { grid.innerHTML = ''; return; }

  grid.innerHTML = filteredResources.map((r, i) => `
    <article class="resource-card" role="listitem" style="animation-delay:${i * 40}ms" aria-label="${r.name}">
      <div class="card-img">
        ${r.image
          ? `<img src="${r.image}" alt="${r.name}" loading="lazy" />`
          : `<div class="card-img-placeholder ${catBg(r.category)}">${catEmoji(r.category)}</div>`}
        <span class="card-cat-badge ${catClass(r.category)}">${r.category}</span>
      </div>
      <div class="card-body">
        <h3 class="card-name">${r.name}</h3>
        <p class="card-desc">${r.description}</p>
        <div class="card-meta">
          <div class="card-meta-row">
            <span data-lucide="map-pin" class="w-3.5 h-3.5"></span>
            ${r.address}
          </div>
          <div class="card-meta-row">
            <span data-lucide="clock" class="w-3.5 h-3.5"></span>
            ${r.hours}
          </div>
        </div>
        <div class="card-rating">
          <span class="stars">${renderStars(r.rating)}</span>
          <span class="rating-num">${r.rating}</span>
          <span class="rating-count">(${r.reviews})</span>
        </div>
        <div class="card-tags">${renderTags(r.tags)}</div>
      </div>
      <div class="card-footer">
        <button class="btn-card-primary" onclick="openResourceModal(${r.id})">View Details</button>
        <a href="${r.website}" target="_blank" rel="noopener" class="btn-card-secondary" title="Visit website" aria-label="Visit ${r.name} website">
          <span data-lucide="external-link" class="w-4 h-4"></span>
        </a>
        <button class="btn-card-secondary" onclick="shareResource(${r.id})" title="Share resource" aria-label="Share ${r.name}">
          <span data-lucide="share-2" class="w-4 h-4"></span>
        </button>
      </div>
    </article>`).join('');

  lucide.createIcons();

  if (ttsEnabled) {
    document.querySelectorAll('.resource-card').forEach(c => c.addEventListener('mouseenter', handleTTSHover));
  }
}

/* ── List Render ── */
function renderList() {
  const list = document.getElementById('resource-list');
  if (!list || !filteredResources.length) { if (list) list.innerHTML = ''; return; }

  list.innerHTML = filteredResources.map((r, i) => `
    <article class="resource-list-item" role="listitem" style="animation-delay:${i * 30}ms">
      <div class="list-img">
        ${r.image
          ? `<img src="${r.image}" alt="${r.name}" loading="lazy" />`
          : `<div style="width:100%;height:100%;background:${catBgHex(r.category)};display:flex;align-items:center;justify-content:center;font-size:28px">${catEmoji(r.category)}</div>`}
      </div>
      <div class="list-body">
        <h3 class="list-name">${r.name}</h3>
        <p class="list-desc">${r.description}</p>
        <div class="list-meta">
          <span class="list-meta-item"><span data-lucide="tag" class="w-3 h-3"></span> ${r.category}</span>
          <span class="list-meta-item"><span data-lucide="map-pin" class="w-3 h-3"></span> ${r.address.split(',')[0]}</span>
          <span class="list-meta-item">⭐ ${r.rating} (${r.reviews})</span>
          <span class="list-meta-item"><span data-lucide="clock" class="w-3 h-3"></span> ${r.hours}</span>
        </div>
        <div class="card-tags" style="margin-top:8px">${renderTags(r.tags)}</div>
      </div>
      <div class="list-actions">
        <button class="btn-card-primary" onclick="openResourceModal(${r.id})" style="white-space:nowrap;padding:10px 16px">View</button>
      </div>
    </article>`).join('');

  lucide.createIcons();
}

/* ═══════════════════════════════════════════════════════
   MAP VIEW (Leaflet)
═══════════════════════════════════════════════════════ */
function initMap() {
  if (mapInstance) { updateMapMarkers(); return; }

  mapInstance = L.map('resource-map', {
    center: [38.4496, -78.8689],
    zoom: 13,
    zoomControl: true
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  }).addTo(mapInstance);

  updateMapMarkers();
}

function updateMapMarkers() {
  if (!mapInstance) return;
  mapMarkers.forEach(m => mapInstance.removeLayer(m));
  mapMarkers = [];

  filteredResources.forEach(r => {
    const catColor = catHex(r.category);
    const icon = L.divIcon({
      className: '',
      html: `<div style="
        width:36px;height:36px;border-radius:50% 50% 50% 0;
        background:${catColor};border:3px solid white;
        box-shadow:0 3px 12px rgba(0,0,0,.3);
        display:flex;align-items:center;justify-content:center;
        font-size:16px;transform:rotate(-45deg);cursor:pointer;
      "><span style="transform:rotate(45deg)">${catEmoji(r.category)}</span></div>`,
      iconSize: [36, 36],
      iconAnchor: [18, 36],
      popupAnchor: [0, -36]
    });

    const marker = L.marker([r.lat, r.lng], { icon })
      .addTo(mapInstance)
      .bindPopup(`
        <div class="map-popup">
          <h3>${r.name}</h3>
          <span class="cat-badge ${catClass(r.category)}">${r.category}</span>
          <p>⭐ ${r.rating} · ${r.reviews} reviews</p>
          <p>📍 ${r.address}</p>
          <p>🕐 ${r.hours}</p>
          <a href="#" onclick="openResourceModal(${r.id}); return false;">View Full Details →</a>
        </div>
      `, { maxWidth: 260 });

    mapMarkers.push(marker);
  });
}

/* ═══════════════════════════════════════════════════════
   RESOURCE DETAIL MODAL
═══════════════════════════════════════════════════════ */
function openResourceModal(id) {
  const r = RESOURCES.find(x => x.id === id);
  if (!r) return;

  const reviews = pendingReviews[id] || [];
  const allRatings = reviews.map(rv => rv.rating);
  const avgRating = allRatings.length
    ? (allRatings.reduce((a, b) => a + b, 0) / allRatings.length).toFixed(1)
    : r.rating;
  const totalReviews = r.reviews + reviews.length;

  document.getElementById('modal-content').innerHTML = `
    <img class="modal-img" src="${r.image || ''}" alt="${r.name}" ${!r.image ? 'style="display:none"' : ''} />
    <div class="modal-body">
      <span class="modal-cat ${catClass(r.category)}">${r.category}</span>
      <h2 class="modal-title" id="modal-title">${r.name}</h2>

      <div class="modal-meta">
        <div class="modal-meta-row"><span data-lucide="map-pin" class="w-4 h-4"></span>${r.address}</div>
        <div class="modal-meta-row"><span data-lucide="phone" class="w-4 h-4"></span>${r.phone}</div>
        <div class="modal-meta-row"><span data-lucide="mail" class="w-4 h-4"></span>${r.email}</div>
        <div class="modal-meta-row"><span data-lucide="clock" class="w-4 h-4"></span>${r.hours}</div>
        <div class="modal-meta-row card-rating">
          <span class="stars">${renderStars(parseFloat(avgRating))}</span>
          <span class="rating-num">${avgRating}</span>
          <span class="rating-count">(${totalReviews} reviews)</span>
        </div>
      </div>

      <p class="modal-desc">${r.description}</p>

      <div class="modal-tags">${renderTags(r.tags)}</div>

      <div class="modal-actions">
        <a href="${r.website}" target="_blank" rel="noopener" class="btn-modal-primary">
          Visit Website
        </a>
        <button onclick="shareResource(${r.id})" class="btn-modal-secondary">
          Share Resource
        </button>
      </div>

      <!-- Reviews -->
      <div class="modal-reviews">
        <h4>Community Reviews</h4>
        <div class="review-form" id="review-form-${id}">
          <div class="star-picker" role="group" aria-label="Rate this resource" id="star-picker-${id}">
            ${[1,2,3,4,5].map(n =>
              `<button class="star-btn" data-val="${n}" onclick="setStarRating(${id}, ${n})" aria-label="${n} star"
                aria-pressed="false">★</button>`
            ).join('')}
          </div>
          <input class="review-input" type="text" id="review-text-${id}" placeholder="Write a short review..." maxlength="200" aria-label="Review text" />
          <button class="btn-review-submit" onclick="submitReview(${id})">Post Review</button>
        </div>
        <div class="review-list" id="review-list-${id}">
          ${reviews.map(rv => `
            <div class="review-item">
              <div class="review-header">
                <span class="reviewer-name">${rv.author}</span>
                <span class="review-stars">${'★'.repeat(rv.rating)}${'☆'.repeat(5 - rv.rating)}</span>
              </div>
              <p class="review-text">${rv.text}</p>
            </div>`).join('') || '<p style="font-size:13px;color:#94A3B8;text-align:center;padding:16px 0">No reviews yet — be the first!</p>'}
        </div>
      </div>
    </div>
  `;

  document.getElementById('resource-modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  lucide.createIcons();
}

let currentStarRatings = {};
function setStarRating(resourceId, val) {
  currentStarRatings[resourceId] = val;
  const picker = document.getElementById(`star-picker-${resourceId}`);
  if (!picker) return;
  picker.querySelectorAll('.star-btn').forEach(btn => {
    const v = parseInt(btn.dataset.val);
    btn.classList.toggle('active', v <= val);
    btn.setAttribute('aria-pressed', String(v <= val));
  });
}

function submitReview(resourceId) {
  const rating = currentStarRatings[resourceId];
  const textEl = document.getElementById(`review-text-${resourceId}`);
  const text = textEl?.value?.trim();

  if (!rating) { showToast('Please select a star rating'); return; }
  if (!text) { showToast('Please write a review'); return; }

  if (!pendingReviews[resourceId]) pendingReviews[resourceId] = [];
  pendingReviews[resourceId].push({
    author: currentUser || 'Anonymous',
    rating,
    text,
    date: new Date().toLocaleDateString()
  });

  delete currentStarRatings[resourceId];
  showToast('Review submitted — thank you!');
  openResourceModal(resourceId); // re-render
}

function closeResourceModal() {
  document.getElementById('resource-modal').classList.add('hidden');
  document.body.style.overflow = '';
}

function closeModal(e) {
  if (e.target === document.getElementById('resource-modal')) closeResourceModal();
}

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    closeResourceModal();
    closeLoginModal();
  }
});

function shareResource(id) {
  const r = RESOURCES.find(x => x.id === id);
  if (!r) return;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(`${window.location.href.split('#')[0]}#resource-${id}`)
      .then(() => showToast(`Link copied: ${r.name}`))
      .catch(() => showToast(`Share: ${r.name} — ${r.phone}`));
  } else {
    showToast(`${r.name} — ${r.phone}`);
  }
}

/* ═══════════════════════════════════════════════════════
   CALENDAR
═══════════════════════════════════════════════════════ */
function initCalendar() {
  renderEvents();
}

function filterEvents(type) {
  currentEventFilter = type;
  document.querySelectorAll('.cal-filter-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.type === type);
  });
  renderEvents();
}

function setCalView(view) {
  currentCalView = view;
  document.getElementById('cal-list-btn').classList.toggle('active', view === 'list');
  document.getElementById('cal-grid-btn').classList.toggle('active', view === 'grid');
  document.getElementById('cal-list-btn').setAttribute('aria-pressed', String(view === 'list'));
  document.getElementById('cal-grid-btn').setAttribute('aria-pressed', String(view === 'grid'));
  renderEvents();
}

function renderEvents() {
  const container = document.getElementById('events-container');
  if (!container) return;

  const filtered = currentEventFilter === 'all'
    ? EVENTS
    : EVENTS.filter(e => e.type === currentEventFilter);

  container.className = currentCalView === 'grid' ? 'events-grid' : 'events-list';

  if (!filtered.length) {
    container.innerHTML = '<p style="text-align:center;color:#94A3B8;padding:40px">No events match this filter.</p>';
    return;
  }

  container.innerHTML = filtered.map((ev, i) => {
    const d = new Date(ev.date);
    const month = d.toLocaleString('default', { month: 'short' }).toUpperCase();
    const day = d.getDate();
    const typeClass = eventTypeClass(ev.type);
    return `
      <article class="event-card" role="listitem" style="animation-delay:${i * 50}ms">
        <div class="event-date-box" aria-label="${month} ${day}">
          <div class="event-month">${month}</div>
          <div class="event-day">${day}</div>
        </div>
        <div class="event-body">
          <span class="event-type-badge ${typeClass}">${ev.type}</span>
          <h3 class="event-title">${ev.title}</h3>
          <p class="event-desc">${ev.description}</p>
          <div class="event-meta">
            <span class="event-meta-item"><span data-lucide="clock" class="w-3 h-3"></span>${ev.time}</span>
            <span class="event-meta-item"><span data-lucide="map-pin" class="w-3 h-3"></span>${ev.location}</span>
            <span class="event-meta-item"><span data-lucide="building-2" class="w-3 h-3"></span>${ev.organization}</span>
          </div>
        </div>
        <div class="event-actions">
          <button class="btn-register" onclick="registerEvent('${ev.title}')">Register</button>
          ${ev.free ? '<span class="event-free-badge">Free</span>' : ''}
        </div>
      </article>`;
  }).join('');

  lucide.createIcons();
}

function registerEvent(title) {
  showToast(`Registered for: ${title}`);
}

/* ═══════════════════════════════════════════════════════
   COMMUNITY STORIES
═══════════════════════════════════════════════════════ */
function initStories() {
  const grid = document.getElementById('stories-grid');
  if (!grid) return;

  grid.innerHTML = STORIES.map((s, i) => `
    <article class="story-card" role="listitem" style="animation-delay:${i * 80}ms">
      <div class="story-img">
        <img src="${s.image}" alt="${s.title}" loading="lazy" />
      </div>
      <div class="story-body">
        <span class="story-cat">${s.category}</span>
        <h3 class="story-title">${s.title}</h3>
        <p class="story-excerpt">${s.excerpt}</p>
        <div class="story-footer">
          <div>
            <p class="story-author">${s.author}</p>
            <p class="story-date">${s.date} · ${s.readTime}</p>
          </div>
          <button class="story-read" onclick="readStory(${s.id})" aria-label="Read story: ${s.title}">
            Read more <span data-lucide="arrow-right" class="w-4 h-4"></span>
          </button>
        </div>
      </div>
    </article>`).join('');

  lucide.createIcons();
}

function readStory(id) {
  const s = STORIES.find(x => x.id === id);
  if (!s) return;
  showToast(`Opening: ${s.title}`);
  // Could open a modal — for now just show toast
}

/* ═══════════════════════════════════════════════════════
   RESOURCE SUBMISSION FORM
═══════════════════════════════════════════════════════ */
function initForm() {
  const form = document.getElementById('resource-form');
  if (!form) return;

  form.addEventListener('submit', handleFormSubmit);

  // Drag-and-drop for file upload
  const dropArea = document.getElementById('file-drop');
  if (dropArea) {
    dropArea.addEventListener('dragover', e => { e.preventDefault(); dropArea.classList.add('drag-over'); });
    dropArea.addEventListener('dragleave', () => dropArea.classList.remove('drag-over'));
    dropArea.addEventListener('drop', e => {
      e.preventDefault();
      dropArea.classList.remove('drag-over');
      const file = e.dataTransfer.files[0];
      if (file) previewFile(file);
    });
  }
}

function handleFormSubmit(e) {
  e.preventDefault();
  const errEl = document.getElementById('form-error');
  errEl.classList.add('hidden');

  const name = document.getElementById('f-name').value.trim();
  const category = document.getElementById('f-category').value;
  const address = document.getElementById('f-address').value.trim();
  const desc = document.getElementById('f-desc').value.trim();

  if (!name) { showFormError('Resource name is required.'); return; }
  if (!category) { showFormError('Please select a category.'); return; }
  if (!address) { showFormError('Address is required.'); return; }
  if (!desc) { showFormError('Description is required.'); return; }

  const tags = [...document.querySelectorAll('#tag-checkboxes input:checked')].map(c => c.value);

  const submission = {
    id: Date.now(),
    name,
    category,
    address,
    phone: document.getElementById('f-phone').value,
    email: document.getElementById('f-email').value,
    website: document.getElementById('f-website').value,
    description: desc,
    tags,
    submittedBy: currentUser || 'Anonymous',
    submittedAt: new Date().toLocaleString()
  };

  submissionQueue.push(submission);
  renderAdminQueue();

  document.getElementById('resource-form').classList.add('hidden');
  document.getElementById('submit-success').classList.remove('hidden');
}

function showFormError(msg) {
  const el = document.getElementById('form-error');
  el.textContent = msg;
  el.classList.remove('hidden');
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function resetForm() {
  document.getElementById('resource-form').reset();
  document.getElementById('resource-form').classList.remove('hidden');
  document.getElementById('submit-success').classList.add('hidden');
  document.getElementById('form-error').classList.add('hidden');
  document.getElementById('file-preview').classList.add('hidden');
}

function handleFileUpload(e) {
  const file = e.target.files[0];
  if (file) previewFile(file);
}

function previewFile(file) {
  const preview = document.getElementById('file-preview');
  if (preview) {
    preview.classList.remove('hidden');
    preview.innerHTML = `
      <span data-lucide="file-check" class="w-4 h-4" style="display:inline-flex;vertical-align:middle;margin-right:6px"></span>
      ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
    lucide.createIcons();
  }
}

/* ═══════════════════════════════════════════════════════
   ADMIN QUEUE
═══════════════════════════════════════════════════════ */
function renderAdminQueue() {
  const el = document.getElementById('admin-queue');
  if (!el) return;

  if (!submissionQueue.length) {
    el.innerHTML = `<div class="empty-queue"><span data-lucide="inbox" class="w-10 h-10 mx-auto mb-3 text-slate-300" style="display:block;margin:0 auto 12px"></span><p style="color:#94A3B8;text-align:center">No submissions pending review</p></div>`;
    lucide.createIcons();
    return;
  }

  el.innerHTML = submissionQueue.map((sub, i) => `
    <div class="admin-item">
      <div class="admin-item-body">
        <h3 class="admin-item-name">${sub.name}</h3>
        <p class="admin-item-desc">${sub.description}</p>
        <p style="font-size:12px;color:#94A3B8;margin-top:6px">
          Submitted by ${sub.submittedBy} · ${sub.submittedAt}
        </p>
      </div>
      <div class="admin-actions">
        <button class="btn-approve" onclick="approveSubmission(${i})">
          <span data-lucide="check" class="w-4 h-4" style="display:inline-flex;vertical-align:middle;margin-right:4px"></span>
          Approve
        </button>
        <button class="btn-reject" onclick="rejectSubmission(${i})">
          <span data-lucide="x" class="w-4 h-4" style="display:inline-flex;vertical-align:middle;margin-right:4px"></span>
          Reject
        </button>
      </div>
    </div>`).join('');
  lucide.createIcons();
}

function approveSubmission(i) {
  const sub = submissionQueue[i];
  if (!sub) return;

  // Add to resources list
  const newResource = {
    id: RESOURCES.length + Date.now(),
    name: sub.name,
    category: sub.category,
    subcategory: sub.category,
    description: sub.description,
    address: sub.address,
    phone: sub.phone || 'N/A',
    email: sub.email || 'N/A',
    website: sub.website || '#',
    hours: 'Contact for hours',
    rating: 4.0,
    reviews: 0,
    tags: sub.tags || [],
    cost: 'free',
    ageGroup: 'all',
    availability: 'weekdays',
    lat: 38.4496 + (Math.random() - .5) * .02,
    lng: -78.8689 + (Math.random() - .5) * .02,
    image: '',
    featured: false,
    story: ''
  };
  RESOURCES.push(newResource);
  submissionQueue.splice(i, 1);

  renderAdminQueue();
  applyFilters();
  showToast(`"${sub.name}" approved and added to directory`);
}

function rejectSubmission(i) {
  const sub = submissionQueue[i];
  submissionQueue.splice(i, 1);
  renderAdminQueue();
  showToast(`Submission "${sub.name}" rejected`);
}

/* ═══════════════════════════════════════════════════════
   COMPARE
═══════════════════════════════════════════════════════ */
function initCompare() {
  const selA = document.getElementById('compare-a');
  const selB = document.getElementById('compare-b');
  if (!selA || !selB) return;

  RESOURCES.forEach(r => {
    selA.innerHTML += `<option value="${r.id}">${r.name}</option>`;
    selB.innerHTML += `<option value="${r.id}">${r.name}</option>`;
  });

  // Default selection
  if (RESOURCES.length >= 2) {
    selA.value = RESOURCES[0].id;
    selB.value = RESOURCES[1].id;
    renderComparison();
  }
}

function renderComparison() {
  const aId = parseInt(document.getElementById('compare-a').value);
  const bId = parseInt(document.getElementById('compare-b').value);
  const result = document.getElementById('comparison-result');

  if (!aId || !bId || aId === bId) {
    result.innerHTML = '';
    return;
  }

  const a = RESOURCES.find(r => r.id === aId);
  const b = RESOURCES.find(r => r.id === bId);
  if (!a || !b) return;

  const winner = a.rating >= b.rating ? a : b;

  result.innerHTML = [a, b].map(r => `
    <div class="compare-card ${r.id === winner.id ? 'winner' : ''}">
      ${r.id === winner.id ? '<span class="compare-winner-badge">Higher Rated</span>' : ''}
      <h3 style="font-size:17px;font-weight:800;color:var(--navy);margin:0 0 16px">${r.name}</h3>
      <div class="compare-row"><span class="compare-row-label">Category</span><span class="compare-row-val">${r.category}</span></div>
      <div class="compare-row"><span class="compare-row-label">Rating</span><span class="compare-row-val">⭐ ${r.rating}</span></div>
      <div class="compare-row"><span class="compare-row-label">Reviews</span><span class="compare-row-val">${r.reviews}</span></div>
      <div class="compare-row"><span class="compare-row-label">Cost</span><span class="compare-row-val">${r.cost === 'free' ? '✅ Free' : '💰 Paid'}</span></div>
      <div class="compare-row"><span class="compare-row-label">Hours</span><span class="compare-row-val">${r.hours}</span></div>
      <div class="compare-row"><span class="compare-row-label">Age Group</span><span class="compare-row-val">${r.ageGroup}</span></div>
      <button class="btn-card-primary" style="width:100%;margin-top:16px;padding:11px" onclick="openResourceModal(${r.id})">View Details</button>
    </div>`).join('');
}

/* ═══════════════════════════════════════════════════════
   CHARTS
═══════════════════════════════════════════════════════ */
function initCharts() {
  // Category chart
  const categories = ['Food', 'Health', 'Education', 'Housing', 'Volunteer', 'Support'];
  const catCounts = categories.map(c => RESOURCES.filter(r => r.category === c).length);

  const catCtx = document.getElementById('category-chart');
  if (catCtx) {
    new Chart(catCtx, {
      type: 'doughnut',
      data: {
        labels: categories,
        datasets: [{
          data: catCounts,
          backgroundColor: ['#F97316','#EF4444','#3B82F6','#10B981','#8B5CF6','#F59E0B'],
          borderWidth: 0,
          hoverOffset: 6
        }]
      },
      options: {
        plugins: { legend: { position: 'bottom', labels: { padding: 16, usePointStyle: true, font: { family: 'Inter', size: 12 } } } },
        cutout: '65%',
        animation: { animateScale: true }
      }
    });
  }

  // Rating chart
  const avgRatings = categories.map(c => {
    const items = RESOURCES.filter(r => r.category === c);
    return items.length ? +(items.reduce((s, r) => s + r.rating, 0) / items.length).toFixed(2) : 0;
  });

  const ratingCtx = document.getElementById('rating-chart');
  if (ratingCtx) {
    new Chart(ratingCtx, {
      type: 'bar',
      data: {
        labels: categories,
        datasets: [{
          label: 'Avg Rating',
          data: avgRatings,
          backgroundColor: 'rgba(20,184,166,.2)',
          borderColor: '#14B8A6',
          borderWidth: 2,
          borderRadius: 8,
          hoverBackgroundColor: 'rgba(20,184,166,.4)'
        }]
      },
      options: {
        scales: {
          y: { min: 3.5, max: 5, grid: { color: 'rgba(0,0,0,.04)' }, ticks: { font: { family: 'Inter', size: 11 } } },
          x: { grid: { display: false }, ticks: { font: { family: 'Inter', size: 11 } } }
        },
        plugins: { legend: { display: false } },
        animation: { duration: 1200, easing: 'easeOutQuart' }
      }
    });
  }
}

/* ═══════════════════════════════════════════════════════
   TOAST NOTIFICATION
═══════════════════════════════════════════════════════ */
let toastTimer = null;
function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add('hidden'), 3200);
}

/* ═══════════════════════════════════════════════════════
   HELPERS — Categories
═══════════════════════════════════════════════════════ */
function catClass(cat) {
  const map = { Food: 'cat-food', Health: 'cat-health', Education: 'cat-education', Housing: 'cat-housing', Volunteer: 'cat-volunteer', Support: 'cat-support' };
  return map[cat] || 'cat-support';
}
function catBg(cat) {
  const map = { Food: 'bg-orange-50', Health: 'bg-red-50', Education: 'bg-blue-50', Housing: 'bg-emerald-50', Volunteer: 'bg-purple-50', Support: 'bg-yellow-50' };
  return map[cat] || 'bg-slate-50';
}
function catBgHex(cat) {
  const map = { Food: '#FFF7ED', Health: '#FEF2F2', Education: '#EFF6FF', Housing: '#ECFDF5', Volunteer: '#F5F3FF', Support: '#FFFBEB' };
  return map[cat] || '#F8FAFC';
}
function catHex(cat) {
  const map = { Food: '#F97316', Health: '#EF4444', Education: '#3B82F6', Housing: '#10B981', Volunteer: '#8B5CF6', Support: '#F59E0B' };
  return map[cat] || '#94A3B8';
}
function catEmoji(cat) {
  const map = { Food: '🍎', Health: '🏥', Education: '📚', Housing: '🏠', Volunteer: '🤝', Support: '💛' };
  return map[cat] || '📌';
}
function eventTypeClass(type) {
  const map = { 'Community Event': 'ev-community', 'Workshop': 'ev-workshop', 'Volunteer': 'ev-volunteer' };
  return map[type] || 'ev-community';
}

/* ─── Star Renderer ─── */
function renderStars(rating) {
  const full = Math.floor(rating);
  const half = rating % 1 >= 0.5;
  const empty = 5 - full - (half ? 1 : 0);
  return '★'.repeat(full) + (half ? '½' : '') + '☆'.repeat(empty);
}

/* ─── Tag Renderer ─── */
function renderTags(tags) {
  const classMap = {
    'Free': 'tag-free',
    'Family Friendly': 'tag-family',
    'Emergency Support': 'tag-emergency',
    'Volunteer Opportunity': 'tag-volunteer',
    'Youth': 'tag-youth',
    'Seniors': 'tag-senior',
    'STEM': 'tag-volunteer',
    'ESL': 'tag-family',
    'Crisis Support': 'tag-emergency',
    'Sliding Scale': 'tag-free',
    'Transportation': 'tag-default',
    'Academic': 'tag-family',
    'Legal Aid': 'tag-default',
    'Creative': 'tag-volunteer',
    'No Documentation': 'tag-free'
  };
  return tags.slice(0, 3).map(t =>
    `<span class="tag ${classMap[t] || 'tag-default'}">${t}</span>`
  ).join('');
}
