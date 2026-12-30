const $ = s => document.querySelector(s);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// Thanh tiến trình và điều hướng chấm cho từng section.
const sectionNavButtons = [...document.querySelectorAll('#sectionNav button')];
const pages = [...document.querySelectorAll('main > section.page')];
let activePage = pages[0] || null;
let pagingUntil = 0;
let wheelGestureLocked = false;
let wheelResetTimer = 0;

function setActivePage(page) {
  if (!page) return;
  const pageChanged = activePage !== page;
  activePage = page;
  pages.forEach(item => item.classList.toggle('is-active', item === page));
  sectionNavButtons.forEach(button => {
    button.classList.toggle('active', button.dataset.target === page.id);
  });
  if (pageChanged) sparkleOnPageChange(page);
}

function updateActivePage(entries) {
  const visiblePages = entries.filter(entry => entry.isIntersecting);
  if (!visiblePages.length) return;
  visiblePages.sort((a, b) => {
    const center = innerHeight / 2;
    const aCenter = a.boundingClientRect.top + a.boundingClientRect.height / 2;
    const bCenter = b.boundingClientRect.top + b.boundingClientRect.height / 2;
    return Math.abs(aCenter - center) - Math.abs(bCenter - center);
  });
  setActivePage(visiblePages[0].target);
}

const pageObserver = new IntersectionObserver(updateActivePage, {
  rootMargin:'-45% 0px -45% 0px'
});
pages.forEach(page => pageObserver.observe(page));
setActivePage(activePage);
document.body.classList.add('js-paging');

function updateScrollProgress() {
  const scrollable = document.scrollingElement.scrollHeight - innerHeight;
  const ratio = scrollable > 0 ? scrollY / scrollable : 0;
  $('#scrollProgress span').style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
}
addEventListener('scroll', updateScrollProgress, {passive:true});
function scrollToPage(page) {
  page?.scrollIntoView({
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block:'start'
  });
}
function pageOverflow(page, direction) {
  if (!page) return 0;
  const rect = page.getBoundingClientRect();
  return direction > 0 ? rect.bottom - innerHeight : -rect.top;
}
function canScrollWithinPage(page, direction) {
  return pageOverflow(page, direction) > 32;
}
function scrollPageRemainder(page, direction) {
  const overflow = pageOverflow(page, direction);
  if (overflow <= 8 || overflow > 32) return false;
  window.scrollTo({
    top:Math.max(0, scrollY + direction * overflow),
    behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
  });
  pagingUntil = Date.now() + 350;
  return true;
}
function moveOnePage(direction) {
  if (Date.now() < pagingUntil) return false;
  const index = pages.indexOf(activePage);
  const target = pages[index + direction];
  if (!target) return false;
  pagingUntil = Date.now() + 750;
  scrollToPage(target);
  return true;
}

addEventListener('wheel', event => {
  if (document.body.classList.contains('locked') || event.defaultPrevented) return;
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest('dialog[open], input, textarea, select')) return;
  if (Math.abs(event.deltaY) < 1 || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;

  if (wheelGestureLocked) {
    event.preventDefault();
    clearTimeout(wheelResetTimer);
    wheelResetTimer = setTimeout(() => wheelGestureLocked = false, 420);
    return;
  }

  const direction = event.deltaY > 0 ? 1 : -1;
  if (canScrollWithinPage(activePage, direction)) return;
  const index = pages.indexOf(activePage);
  const hasNextPage = !!pages[index + direction];
  if (pageOverflow(activePage, direction) <= 0 && !hasNextPage) return;

  event.preventDefault();
  wheelGestureLocked = true;
  wheelResetTimer = setTimeout(() => wheelGestureLocked = false, 420);
  if (!scrollPageRemainder(activePage, direction)) moveOnePage(direction);
}, {passive:false});

let pagingTouchStart = null;
addEventListener('touchstart', event => {
  if (document.body.classList.contains('locked') || Date.now() < pagingUntil || document.querySelector('dialog[open]')) return;
  const touch = event.changedTouches[0];
  pagingTouchStart = {x:touch.clientX, y:touch.clientY, swiping:false, nativeScroll:false};
}, {passive:true});
addEventListener('touchmove', event => {
  if (!pagingTouchStart || pagingTouchStart.nativeScroll) return;
  const touch = event.changedTouches[0];
  if (!touch) return;
  const deltaY = pagingTouchStart.y - touch.clientY;
  const deltaX = pagingTouchStart.x - touch.clientX;
  if (Math.abs(deltaY) < 14 || Math.abs(deltaY) <= Math.abs(deltaX)) return;
  const direction = deltaY > 0 ? 1 : -1;
  if (canScrollWithinPage(activePage, direction)) {
    pagingTouchStart.nativeScroll = true;
    return;
  }
  pagingTouchStart.swiping = true;
  event.preventDefault();
}, {passive:false});
addEventListener('touchend', event => {
  if (!pagingTouchStart) return;
  const touch = event.changedTouches[0];
  if (!touch) return;
  const deltaY = pagingTouchStart.y - touch.clientY;
  const deltaX = pagingTouchStart.x - touch.clientX;
  if (pagingTouchStart.swiping && !pagingTouchStart.nativeScroll &&
      Math.abs(deltaY) >= 48 && Math.abs(deltaY) > Math.abs(deltaX)) {
    const direction = deltaY > 0 ? 1 : -1;
    if (!scrollPageRemainder(activePage, direction)) moveOnePage(direction);
  }
  pagingTouchStart = null;
}, {passive:true});
addEventListener('touchcancel', () => pagingTouchStart = null, {passive:true});

sectionNavButtons.forEach(button => {
  button.onclick = () => {
    const page = pages.find(item => item.id === button.dataset.target);
    scrollToPage(page);
  };
});
updateScrollProgress();

// Draw a calm, fixed gold-light atmosphere while an invitation section is visible.
const atmosphereCanvas = $('#heroAtmosphere');
const atmosphereContext = atmosphereCanvas.getContext('2d');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const glows = Array.from({length:8}, (_, index) => ({
  x: (index * 0.173 + 0.07) % 1,
  y: (index * 0.271 + 0.13) % 1,
  radius: 40 + ((index * 37) % 71),
  alpha: 0.08 + ((index * 13) % 11) / 100,
  phase: index * 1.7
}));
const motes = Array.from({length:30}, (_, index) => ({
  x: ((index * 0.61803398875) % 1),
  y: ((index * 0.347) % 1),
  radius: 1 + ((index * 7) % 4) / 2,
  speed: 0.0007 + ((index * 11) % 9) / 10000,
  phase: index * 2.13
}));
const pageSparkles = [];
const pageSparkleDuration = 1200;
let motesBurstStarted = 0;
let atmosphereFrame = 0;
let atmosphereLastPaint = 0;
const atmosphereSectionsVisible = new Set();
function resizeAtmosphere() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  atmosphereCanvas.width = Math.round(innerWidth * dpr);
  atmosphereCanvas.height = Math.round(innerHeight * dpr);
  atmosphereCanvas.style.width = `${innerWidth}px`;
  atmosphereCanvas.style.height = `${innerHeight}px`;
  atmosphereContext.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (reducedMotion.matches) drawAtmosphere(0, true);
}
function drawAtmosphere(time, staticFrame = false) {
  const width = innerWidth, height = innerHeight;
  const drawTime = staticFrame ? performance.now() : time;
  const burstProgress = motesBurstStarted
    ? Math.max(0, Math.min(1, (drawTime - motesBurstStarted) / pageSparkleDuration))
    : 1;
  const burstScale = motesBurstStarted ? 1 + 0.4 * (1 - burstProgress) : 1;
  atmosphereContext.clearRect(0, 0, width, height);
  glows.forEach(glow => {
    const drift = staticFrame ? 0 : Math.sin(time / 18000 + glow.phase);
    const x = glow.x * width + drift * 24;
    const y = glow.y * height + Math.cos(time / 24000 + glow.phase) * 18;
    const radius = glow.radius;
    const gradient = atmosphereContext.createRadialGradient(x, y, 0, x, y, radius);
    gradient.addColorStop(0, `rgba(214,185,138,${glow.alpha})`);
    gradient.addColorStop(1, 'rgba(214,185,138,0)');
    atmosphereContext.fillStyle = gradient;
    atmosphereContext.beginPath();
    atmosphereContext.arc(x, y, radius, 0, Math.PI * 2);
    atmosphereContext.fill();
  });
  motes.forEach(mote => {
    const rise = staticFrame ? 0 : (time * mote.speed) % 1;
    const y = ((mote.y - rise + 1) % 1) * height;
    const twinkle = staticFrame ? 0.72 : 0.48 + (Math.sin(time / 850 + mote.phase) + 1) * 0.26;
    const x = mote.x * width + Math.sin(time / 4300 + mote.phase) * 7;
    const brightness = Math.min(1, twinkle * burstScale);
    const radius = mote.radius * burstScale;
    const gradient = atmosphereContext.createRadialGradient(x, y, 0, x, y, radius * 3);
    gradient.addColorStop(0, `rgba(231,207,165,${brightness})`);
    gradient.addColorStop(1, 'rgba(214,185,138,0)');
    atmosphereContext.fillStyle = gradient;
    atmosphereContext.beginPath();
    atmosphereContext.arc(x, y, radius * 3, 0, Math.PI * 2);
    atmosphereContext.fill();
    atmosphereContext.fillStyle = `rgba(231,207,165,${brightness})`;
    atmosphereContext.beginPath();
    atmosphereContext.arc(x, y, radius, 0, Math.PI * 2);
    atmosphereContext.fill();
  });
  for (let index = pageSparkles.length - 1; index >= 0; index--) {
    const star = pageSparkles[index];
    const progress = (drawTime - star.startAt) / star.duration;
    if (progress >= 1) {
      pageSparkles.splice(index, 1);
      continue;
    }
    if (progress < 0) continue;
    const pulse = Math.sin(progress * Math.PI);
    const radius = star.size * (0.65 + pulse * 0.55);
    atmosphereContext.save();
    atmosphereContext.translate(star.x, star.y);
    atmosphereContext.globalAlpha = pulse * 0.48;
    atmosphereContext.fillStyle = '#E7CFA5';
    atmosphereContext.shadowColor = 'rgba(231,207,165,.55)';
    atmosphereContext.shadowBlur = 5;
    atmosphereContext.beginPath();
    for (let point = 0; point < 8; point++) {
      const angle = -Math.PI / 2 + point * Math.PI / 4;
      const pointRadius = point % 2 === 0 ? radius : radius * 0.16;
      const x = Math.cos(angle) * pointRadius;
      const y = Math.sin(angle) * pointRadius;
      if (point === 0) atmosphereContext.moveTo(x, y);
      else atmosphereContext.lineTo(x, y);
    }
    atmosphereContext.closePath();
    atmosphereContext.fill();
    atmosphereContext.restore();
  }
  if (motesBurstStarted && drawTime - motesBurstStarted >= pageSparkleDuration) {
    motesBurstStarted = 0;
  }
}
function hasPageSparkleEffect(time = performance.now()) {
  return pageSparkles.length > 0 ||
    (motesBurstStarted > 0 && time - motesBurstStarted < pageSparkleDuration);
}
function sparkleOnPageChange(page) {
  pageSparkles.length = 0;
  const started = performance.now();
  motesBurstStarted = started;
  const heading = page.querySelector('h1, h2');
  if (heading) {
    const rect = heading.getBoundingClientRect();
    const count = innerWidth <= 600 ? 12 : 20;
    const aboveCount = Math.ceil(count / 2);
    for (let index = 0; index < count; index++) {
      const isAbove = index < aboveCount;
      const onRight = index % 2 === 0;
      const x = isAbove
        ? rect.left + Math.random() * rect.width
        : onRight
          ? rect.right + 8 + Math.random() * 34
          : rect.left - 8 - Math.random() * 34;
      const y = isAbove
        ? rect.top - 8 - Math.random() * 28
        : rect.top + Math.random() * rect.height;
      pageSparkles.push({
        x:Math.max(5, Math.min(innerWidth - 5, x)),
        y:Math.max(5, Math.min(innerHeight - 5, y)),
        size:2.5 + Math.random() * 1.8,
        startAt:started + Math.random() * 400,
        duration:700
      });
    }
  }
  if (!document.hidden && document.body.classList.contains('hero-atmosphere-active') && !atmosphereFrame) {
    atmosphereFrame = requestAnimationFrame(animateAtmosphere);
  }
}
function animateAtmosphere(time) {
  if (document.hidden || !document.body.classList.contains('hero-atmosphere-active')) {
    atmosphereFrame = 0;
    return;
  }
  if (reducedMotion.matches && !hasPageSparkleEffect(time)) {
    atmosphereFrame = 0;
    drawAtmosphere(time, true);
    return;
  }
  if (time - atmosphereLastPaint >= 33) {
    drawAtmosphere(time, reducedMotion.matches);
    atmosphereLastPaint = time;
  }
  atmosphereFrame = requestAnimationFrame(animateAtmosphere);
}
function updateAtmosphereVisibility(entries) {
  entries.forEach(entry => {
    if (entry.isIntersecting) atmosphereSectionsVisible.add(entry.target);
    else atmosphereSectionsVisible.delete(entry.target);
  });
  const isVisible = atmosphereSectionsVisible.size > 0;
  document.body.classList.toggle('hero-atmosphere-active', isVisible);
  if (isVisible) {
    stopGlitter();
    document.querySelectorAll('.glitter-star').forEach(star => star.remove());
  } else {
    startGlitter();
  }
  if (isVisible && !document.hidden && (!reducedMotion.matches || hasPageSparkleEffect()) && !atmosphereFrame) {
    atmosphereFrame = requestAnimationFrame(animateAtmosphere);
  }
  if (isVisible && reducedMotion.matches && !hasPageSparkleEffect()) drawAtmosphere(0, true);
}
const atmosphereObserver = new IntersectionObserver(updateAtmosphereVisibility, {threshold:0.18});
atmosphereObserver.observe($('#hero'));
atmosphereObserver.observe($('#ceremony'));
atmosphereObserver.observe($('#album'));
atmosphereObserver.observe($('#timeline'));
atmosphereObserver.observe($('#rsvp'));
atmosphereObserver.observe($('#thanks'));
addEventListener('resize', resizeAtmosphere, {passive:true});
reducedMotion.addEventListener?.('change', () => {
  if (reducedMotion.matches && !hasPageSparkleEffect()) {
    cancelAnimationFrame(atmosphereFrame);
    atmosphereFrame = 0;
    drawAtmosphere(0, true);
  } else if (!document.hidden && document.body.classList.contains('hero-atmosphere-active') && !atmosphereFrame) {
    atmosphereFrame = requestAnimationFrame(animateAtmosphere);
  }
});
resizeAtmosphere();

// Tên khách có thể đến từ query cũ hoặc metadata của trang mời riêng.
const guestParam = new URLSearchParams(location.search).get('khach') || document.querySelector('meta[name="invited-guest"]')?.content;
const guest = guestParam?.trim().slice(0, 60) || '';
if ($('.guest')) $('.guest').textContent = guest || 'Quý khách';
$('#rName').value = guest;

// Mở thiệp + nhạc
const music = $('#music'), musicBtn = $('#musicBtn');
const play = () => music.play().catch(() => {});
music.onplay = () => { musicBtn.classList.add('on'); musicBtn.setAttribute('aria-pressed', 'true'); };
music.onpause = () => { musicBtn.classList.remove('on'); musicBtn.setAttribute('aria-pressed', 'false'); };
musicBtn.onclick = () => music.paused ? play() : music.pause();
let resumeMusicOnReturn = false;
const pauseMusicForBackground = () => {
  if (!music.paused) {
    resumeMusicOnReturn = true;
    music.pause();
  }
};
const resumeMusicFromBackground = () => {
  if (resumeMusicOnReturn && !document.hidden) {
    resumeMusicOnReturn = false;
    play();
  }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pauseMusicForBackground();
    stopGlitter();
    cancelAnimationFrame(atmosphereFrame);
    atmosphereFrame = 0;
  } else {
    startGlitter();
    resumeMusicFromBackground();
    if (document.body.classList.contains('hero-atmosphere-active') &&
        (!reducedMotion.matches || hasPageSparkleEffect()) && !atmosphereFrame) {
      atmosphereFrame = requestAnimationFrame(animateAtmosphere);
    }
  }
});
window.addEventListener('blur', pauseMusicForBackground);
window.addEventListener('focus', resumeMusicFromBackground);
window.addEventListener('pagehide', pauseMusicForBackground);
const openInvitation = () => {
  if (document.body.classList.contains('locked') === false) return;
  $('#invitationCover').classList.add('opening');
  setTimeout(() => $('#invitationCover').classList.add('hide'), 850);
  document.body.classList.remove('locked');
  window.scrollTo(0, 0);
  musicBtn.disabled = false;
  play();
};

let coverOpening = false;
const invitationCover = $('#invitationCover');
invitationCover.addEventListener('click', () => {
  if (coverOpening || !document.body.classList.contains('locked')) return;
  coverOpening = true;
  openInvitation();
});
invitationCover.addEventListener('keydown', event => {
  if ((event.key !== 'Enter' && event.key !== ' ') || coverOpening || !document.body.classList.contains('locked')) return;
  event.preventDefault();
  coverOpening = true;
  openInvitation();
});
invitationCover.addEventListener('wheel', event => {
  if (coverOpening || event.deltaY <= 0) return;
  event.preventDefault();
  coverOpening = true;
  openInvitation();
}, {passive:false});

let coverTouchY = null;
invitationCover.addEventListener('touchstart', event => {
  coverTouchY = event.changedTouches[0]?.clientY ?? null;
}, {passive:true});
invitationCover.addEventListener('touchend', event => {
  if (coverTouchY === null || coverOpening) return;
  const endY = event.changedTouches[0]?.clientY ?? coverTouchY;
  if (coverTouchY - endY > 35) {
    coverOpening = true;
    openInvitation();
  }
  coverTouchY = null;
}, {passive:true});

// Một hệ kim tuyến sao bốn cánh duy nhất, hiện cả trên bìa lẫn nội dung.
const maxGlitter = () => matchMedia('(max-width: 600px)').matches ? 20 : 35;
let glitterTimer = null;
function stopGlitter() {
  clearInterval(glitterTimer);
  glitterTimer = null;
}
function startGlitter() {
  if (document.hidden || glitterTimer) return;
  glitterTimer = setInterval(() => {
    if (document.hidden || document.querySelectorAll('.glitter-star').length >= maxGlitter()) return;
    const glitter = el('i', {className:'glitter-star', 'aria-hidden':'true'});
    glitter.style.left = `${Math.random() * 100}vw`;
    glitter.style.top = `${Math.random() * 100}vh`;
    glitter.style.setProperty('--size', `${6 + Math.random() * 10}px`);
    glitter.style.setProperty('--drift', `${Math.round(Math.random() * 160 - 80)}px`);
    glitter.style.setProperty('--fall-time', `${5 + Math.random() * 5}s`);
    glitter.style.setProperty('--twinkle-time', `${0.65 + Math.random() * 0.9}s`);
    glitter.style.setProperty('--star-color', Math.random() < 0.16 ? '#fff5df' : '#e2bc7a');
    glitter.addEventListener('animationend', event => {
      if (event.animationName === 'starFall') glitter.remove();
    });
    document.body.append(glitter);
  }, 240);
}
startGlitter();

// Đếm ngược
function tick() {
  const s = Math.max(0, Math.floor((new Date(CONFIG.date) - Date.now())/1000));
  const parts = [[Math.floor(s/86400),'ngày'],[Math.floor(s/3600)%24,'giờ'],[Math.floor(s/60)%60,'phút'],[s%60,'giây']];
  $('#countdown').innerHTML = parts.map(([v,l]) => `<div><b>${String(v).padStart(2,'0')}</b>${l}</div>`).join('');
}
tick(); setInterval(tick, 1000);

// Lịch tháng 01/2027 (ngày 1 là thứ Sáu)
const january2027 = ['T2','T3','T4','T5','T6','T7','CN'].map(text => ({text, className:'calendar-heading'}));
for (let i = 0; i < 4; i++) january2027.push({text:'', className:'calendar-empty'});
for (let day = 1; day <= 31; day++) {
  const inFocusWeek = day >= 11 && day <= 17;
  january2027.push({
    text:day,
    className:`calendar-date date-${day}${inFocusWeek ? ' week-focus' : ''}${day === 16 ? ' day' : ''}`
  });
}
january2027.forEach(({text, className}) => $('#calendar').append(el('span', {textContent:text, className})));

function openCalendar() {
  const params = new URLSearchParams({
    action:'TEMPLATE',
    text:'Lễ vu quy Lâm Thị Kim Tuyền & Nguyễn Phùng Hiếu',
    dates:'20270116T073000/20270116T130000',
    ctz:'Asia/Ho_Chi_Minh',
    details:'Chương trình: 07:30 đón khách; 08:00 nhà trai trình tráp và lễ đính hôn; 09:00 khai tiệc; 13:00 tiễn khách.',
    location:'10.312220,105.772515'
  });
  window.open(`https://calendar.google.com/calendar/render?${params}`, '_blank', 'noopener');
}
$('#calendarBtn').onclick = openCalendar;
$('#timelineCalendarBtn').onclick = openCalendar;

// Album coverflow
let cur = 0, timer = 0, albumVisible = false, albumHovered = false, albumTouching = false;
const slides = CONFIG.photos.map((src, i) => {
  const f = el('figure');
  const img = el('img', {src, alt:`Ảnh cưới ${i+1}`, loading:'lazy', decoding:'async'});
  img.onerror = () => img.remove();
  f.append(img); $('#albumContent').append(f); return f;
});
const albumDots = $('#albumDots');
const dots = slides.map((slide, i) => {
  const dot = el('button', {type:'button', className:'album-dot', 'aria-label':`Xem ảnh ${i + 1}`, 'aria-pressed':'false'});
  dot.onclick = () => go(i);
  albumDots.append(dot);
  return dot;
});
const viewer = $('#photoViewer'), viewerImage = $('#viewerImage');
function scheduleAlbumAdvance() {
  clearTimeout(timer);
  timer = 0;
  if (!albumVisible || albumHovered || albumTouching || viewer.open || document.hidden || reducedMotion.matches) return;
  timer = setTimeout(() => {
    timer = 0;
    go(cur + 1);
  }, 4000);
}
const albumVisibilityObserver = new IntersectionObserver(entries => {
  albumVisible = entries.some(entry => entry.isIntersecting);
  scheduleAlbumAdvance();
}, {threshold:.18});
albumVisibilityObserver.observe($('#album'));
$('#album').addEventListener('pointerenter', event => {
  if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;
  albumHovered = true;
  scheduleAlbumAdvance();
});
$('#album').addEventListener('pointerleave', () => {
  albumHovered = false;
  scheduleAlbumAdvance();
});
let touchStart = null, suppressAlbumClick = false;
$('#albumContent').addEventListener('pointerdown', event => {
  if (event.pointerType !== 'touch') return;
  albumTouching = true;
  touchStart = {id:event.pointerId, x:event.clientX, y:event.clientY};
  scheduleAlbumAdvance();
});
$('#albumContent').addEventListener('pointerup', event => {
  if (!touchStart || event.pointerId !== touchStart.id) return;
  const dx = event.clientX - touchStart.x, dy = event.clientY - touchStart.y;
  touchStart = null;
  albumTouching = false;
  if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
    suppressAlbumClick = true;
    go(cur + (dx < 0 ? 1 : -1));
    setTimeout(() => { suppressAlbumClick = false; }, 0);
  } else {
    scheduleAlbumAdvance();
  }
});
$('#albumContent').addEventListener('pointercancel', event => {
  if (!touchStart || event.pointerId !== touchStart.id) return;
  touchStart = null;
  albumTouching = false;
  scheduleAlbumAdvance();
});
function showPhoto(i) {
  cur = (i + slides.length) % slides.length;
  viewerImage.src = CONFIG.photos[cur];
  viewerImage.alt = `Ảnh cưới ${cur + 1}`;
  $('#viewerCaption').textContent = `Ảnh ${cur + 1} / ${slides.length}`;
  go(cur);
}
function openViewer(i) {
  if (!viewer.open) viewer.showModal();
  showPhoto(i);
}
function go(i) {
  const n = slides.length;
  if (!n) return;
  cur = (i + n) % n;
  const step = parseFloat(getComputedStyle($('#albumContent')).getPropertyValue('--album-step')) / 100;
  slides.forEach((f, k) => {
    let d = (k - cur + n) % n;
    if (d > n/2) d -= n;
    const distance = Math.abs(d);
    const scale = distance === 0 ? 1 : distance === 1 ? .84 : distance === 2 ? .70 : .58;
    const brightness = distance === 0 ? 1 : distance === 1 ? .5 : distance === 2 ? .3 : .2;
    f.style.transform = `translateX(calc(-50% + ${d * step * f.offsetWidth}px)) scale(${scale})`;
    f.style.filter = `brightness(${brightness})`;
    f.style.zIndex = String(10 - distance);
    f.style.opacity = distance > 2 ? '0' : '1';
    f.style.pointerEvents = distance > 2 ? 'none' : 'auto';
  });
  dots.forEach((dot, index) => {
    const active = index === cur;
    dot.classList.toggle('active', active);
    dot.setAttribute('aria-pressed', String(active));
  });
  scheduleAlbumAdvance();
}
slides.forEach((slide, i) => {
  slide.addEventListener('click', () => {
    if (suppressAlbumClick) return;
    if (i === cur) openViewer(i);
    else go(i);
  });
});
$('#prev').onclick = () => go(cur - 1);
$('#next').onclick = () => go(cur + 1);
$('#photoClose').onclick = () => viewer.close();
$('#photoPrev').onclick = () => showPhoto(cur - 1);
$('#photoNext').onclick = () => showPhoto(cur + 1);
viewer.addEventListener('close', scheduleAlbumAdvance);
document.addEventListener('visibilitychange', scheduleAlbumAdvance);
reducedMotion.addEventListener?.('change', scheduleAlbumAdvance);
addEventListener('resize', () => go(cur), {passive:true});
document.addEventListener('keydown', event => {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
  if (!viewer.open && !albumVisible) return;
  if (event.target.matches('input, textarea, select, [contenteditable="true"]')) return;
  event.preventDefault();
  const direction = event.key === 'ArrowRight' ? 1 : -1;
  if (viewer.open) showPhoto(cur + direction);
  else go(cur + direction);
});
let viewerX = null;
viewer.ontouchstart = e => viewerX = e.touches[0].clientX;
viewer.ontouchend = e => {
  if (viewerX === null) return;
  const dx = e.changedTouches[0].clientX - viewerX;
  if (Math.abs(dx) > 40) showPhoto(cur + (dx < 0 ? 1 : -1));
  viewerX = null;
};
go(0);

CONFIG.timeline.forEach(([time, title, description]) => {
  const item = el('li', {className:'timeline-item'});
  item.append(
    el('time', {className:'timeline-time', textContent:time}),
    el('h3', {className:'timeline-title', textContent:title}),
    el('p', {className:'timeline-description', textContent:description})
  );
  $('#timelineContent').append(item);
});

// RSVP choices keep the existing values sent to the spreadsheet endpoint.
const rsvpAttendance = $('#rAttend'), rsvpCount = $('#rCount'), rsvpCountField = $('#rsvpCountField');
const attendanceChoices = [...document.querySelectorAll('.attendance-choice')];
function setRsvpAttendance(value) {
  const attending = value === 'yes';
  rsvpAttendance.value = attending ? 'yes' : 'no';
  attendanceChoices.forEach(button => {
    const selected = button.dataset.attend === rsvpAttendance.value;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  rsvpCountField.hidden = !attending;
  rsvpCount.disabled = !attending;
  rsvpCount.required = attending;
  rsvpCount.value = attending ? '1' : '0';
}
attendanceChoices.forEach(button => {
  button.onclick = () => setRsvpAttendance(button.dataset.attend);
});
setRsvpAttendance(rsvpAttendance.value);
$('#backTop').onclick = () => scrollToPage($('#hero'));
$('#shareBtn').onclick = async () => {
  const shareUrl = new URL(location.href);
  shareUrl.searchParams.delete('khach');
  const publicUrl = shareUrl.toString();
  const shareLabel = $('#shareBtnLabel');
  const copyShareLink = async () => {
    if (!navigator.clipboard?.writeText) {
      window.prompt('Sao chép liên kết thiệp:', publicUrl);
      return;
    }
    await navigator.clipboard.writeText(publicUrl);
    shareLabel.textContent = 'Đã sao chép link';
    setTimeout(() => shareLabel.textContent = 'Chia sẻ thiệp', 1800);
  };
  const shareData = {
    title:'Thiệp mời lễ vu quy Kim Tuyền & Phùng Hiếu',
    text:'Trân trọng mời bạn chia vui trong lễ vu quy của chúng mình.',
    url:publicUrl
  };
  try {
    if (navigator.share) {
      await navigator.share(shareData);
    } else {
      await copyShareLink();
    }
  } catch (error) {
    if (error?.name === 'AbortError') return;
    window.prompt('Sao chép liên kết thiệp:', publicUrl);
  }
};
$('#rsvpForm').onsubmit = async e => {
  e.preventDefault();
  const form = $('#rsvpForm'), msg = $('#rMsg'), name = $('#rName').value.trim();
  const message = $('#rMessage').value.trim();
  const setStatus = (state, text) => {
    msg.className = `rsvp-status${state ? ` ${state}` : ''}`;
    msg.textContent = text;
  };
  if (!name) return;
  if (!CONFIG.rsvpUrl) {
    setStatus('is-error', 'Chưa gửi được: thiệp chưa kết nối nơi nhận phản hồi.');
    return;
  }
  const submitButton = form.querySelector('button[type="submit"]');
  const submitLabel = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = 'Đang gửi…';
  setStatus('is-pending', 'Đang gửi hồi âm…');
  try {
    const res = await fetch(CONFIG.rsvpUrl, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({name, attend:rsvpAttendance.value, count:Number(rsvpCount.value), guest, message})
    });
    const result = await res.json();
    if (!res.ok || result?.ok !== true) throw new Error('RSVP endpoint rejected the response');
    setStatus('is-success', 'Cảm ơn bạn đã gửi hồi âm!');
  } catch {
    setStatus('is-error', 'Gửi hồi âm chưa thành công. Dữ liệu đã nhập được giữ lại; bạn thử lại giúp nhé.');
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = submitLabel;
  }
};
