const $ = s => document.querySelector(s);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// Điều hướng từng trang và thanh tiến trình.
const sectionNavButtons = [...document.querySelectorAll('#sectionNav button')];
const pages = [...document.querySelectorAll('main > section.page')];
let activePage = pages[0] || null;
let albumVisible = false;
let pageTransitioning = false;
let pageTransitionTimer = 0;
let wheelGestureActive = false;
let wheelResetTimer = 0;
let wheelGestureNavigated = false;
let queuedPageDirection = 0;
let pageTouchStart = null;
const wheelGestureResetDelay = 300;
const pageTransitionDuration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700;
const coverOpenDuration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 850;

function isEditableTarget(target) {
  return target instanceof Element &&
    !!target.closest('input, textarea, select, [contenteditable="true"]');
}

function pageCanScroll(page, direction) {
  if (!page) return false;
  const maxScroll = page.scrollHeight - page.clientHeight;
  if (maxScroll <= 1) return false;
  return direction > 0 ? page.scrollTop < maxScroll - 1 : page.scrollTop > 1;
}

function updateScrollProgress(index = pages.indexOf(activePage)) {
  const ratio = pages.length > 1 ? index / (pages.length - 1) : 0;
  $('#scrollProgress span').style.width = `${Math.max(0, Math.min(1, ratio)) * 100}%`;
}

function setActivePage(page, triggerEffects = true) {
  if (!page) return;
  const pageChanged = activePage !== page;
  activePage = page;
  pages.forEach(item => item.classList.toggle('is-active', item === page));
  sectionNavButtons.forEach(button => {
    button.classList.toggle('active', button.dataset.target === page.id);
  });
  albumVisible = page.id === 'album';
  updateScrollProgress();
  updateAtmosphereVisibility();
  if (pageChanged && triggerEffects) {
    sparkleOnPageChange(page);
    scheduleAlbumAdvance();
  }
}

function goToPage(index) {
  const nextPage = pages[index];
  if (!nextPage || !activePage || nextPage === activePage ||
      document.body.classList.contains('locked') ||
      document.body.classList.contains('cover-opening') || pageTransitioning ||
      document.querySelector('dialog[open]')) return false;

  const currentIndex = pages.indexOf(activePage);
  const direction = index > currentIndex ? 1 : -1;
  const currentPage = activePage;
  const exitClass = direction > 0 ? 'is-exiting-forward' : 'is-exiting-back';
  const enterClass = direction > 0 ? 'is-entering-forward' : 'is-entering-back';
  pageTransitioning = true;
  currentPage.classList.add(exitClass);
  if (albumVisible) {
    albumVisible = false;
    scheduleAlbumAdvance();
  }

  pageTransitionTimer = setTimeout(() => {
    currentPage.classList.remove('is-active', exitClass);
    nextPage.scrollTop = 0;
    nextPage.classList.add(enterClass);
    nextPage.getBoundingClientRect();
    setActivePage(nextPage);
    pageTransitionTimer = setTimeout(() => {
      nextPage.classList.remove(enterClass);
      pageTransitioning = false;
      if (queuedPageDirection) {
        const direction = queuedPageDirection;
        queuedPageDirection = 0;
        goToPage(pages.indexOf(activePage) + direction);
      }
    }, pageTransitionDuration / 2);
  }, pageTransitionDuration / 2);
  return true;
}

addEventListener('wheel', event => {
  if (document.body.classList.contains('locked') || event.defaultPrevented) return;
  if (document.body.classList.contains('cover-opening')) {
    event.preventDefault();
    return;
  }
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest('dialog[open]')) return;
  if (Math.abs(event.deltaY) < 1 || Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;

  const isNewGesture = !wheelGestureActive;
  wheelGestureActive = true;
  if (isNewGesture) wheelGestureNavigated = false;
  clearTimeout(wheelResetTimer);
  wheelResetTimer = setTimeout(() => {
    wheelGestureActive = false;
    wheelGestureNavigated = false;
  }, wheelGestureResetDelay);

  const direction = event.deltaY > 0 ? 1 : -1;
  if (document.body.classList.contains('cover-ready')) {
    if (direction > 0) {
      event.preventDefault();
      if (isNewGesture) closeMainCover();
    }
    return;
  }
  if (pageTransitioning) {
    event.preventDefault();
    if (isNewGesture && !wheelGestureNavigated) {
      queuedPageDirection = direction;
      wheelGestureNavigated = true;
    }
    return;
  }
  if (pageCanScroll(activePage, direction)) return;
  event.preventDefault();
  if (!wheelGestureNavigated) {
    wheelGestureNavigated = true;
    goToPage(pages.indexOf(activePage) + direction);
  }
}, {passive:false});

addEventListener('touchstart', event => {
  const target = event.target instanceof Element ? event.target : null;
  if (document.body.classList.contains('locked') ||
      document.body.classList.contains('cover-ready') ||
      document.body.classList.contains('cover-opening') ||
      document.querySelector('dialog[open]') || isEditableTarget(target)) return;
  const touch = event.changedTouches[0];
  if (!touch || !activePage) return;
  pageTouchStart = {
    page:activePage,
    transitioning:pageTransitioning,
    x:touch.clientX,
    y:touch.clientY
  };
}, {passive:true});
addEventListener('touchend', event => {
  if (!pageTouchStart) {
    return;
  }
  const touchStart = pageTouchStart;
  pageTouchStart = null;
  if (touchStart.page !== activePage && !touchStart.transitioning) {
    return;
  }
  const touch = event.changedTouches[0];
  if (!touch) return;
  const deltaY = touchStart.y - touch.clientY;
  const deltaX = touchStart.x - touch.clientX;
  if (Math.abs(deltaY) >= 50 && Math.abs(deltaY) > Math.abs(deltaX)) {
    const direction = deltaY > 0 ? 1 : -1;
    if (!pageCanScroll(touchStart.page, direction)) {
      if (pageTransitioning) queuedPageDirection = direction;
      else goToPage(pages.indexOf(activePage) + direction);
    }
  }
}, {passive:true});
addEventListener('touchcancel', () => pageTouchStart = null, {passive:true});

sectionNavButtons.forEach(button => {
  button.onclick = () => {
    const page = pages.find(item => item.id === button.dataset.target);
    const index = pages.indexOf(page);
    if (document.body.classList.contains('cover-ready')) {
      closeMainCover();
      setTimeout(() => goToPage(index), coverOpenDuration);
      return;
    }
    goToPage(index);
  };
});
setActivePage(activePage, false);

document.addEventListener('keydown', event => {
  if (document.body.classList.contains('locked') || pageTransitioning ||
      document.body.classList.contains('cover-opening') ||
      document.querySelector('dialog[open]') || isEditableTarget(event.target) ||
      isEditableTarget(document.activeElement)) return;
  if (document.body.classList.contains('cover-ready')) {
    if (['ArrowDown','PageDown'].includes(event.key)) {
      event.preventDefault();
      closeMainCover();
    }
    return;
  }
  const direction = ['ArrowDown','PageDown'].includes(event.key) ? 1
    : ['ArrowUp','PageUp'].includes(event.key) ? -1
    : 0;
  if (!direction) return;
  event.preventDefault();
  goToPage(pages.indexOf(activePage) + direction);
});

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
  speed: 8 + ((index * 7) % 13),
  sway: 1.5 + ((index * 5) % 4),
  twinklePeriod: 3000 + ((index * 487) % 2001),
  phase: index * 2.13
}));
const pageSparkles = [];
const pageSparkleDuration = 1200;
let motesBurstStarted = 0;
let atmosphereFrame = 0;
let atmosphereLastPaint = 0;
function resizeAtmosphere() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  atmosphereCanvas.width = Math.round(innerWidth * dpr);
  atmosphereCanvas.height = Math.round(innerHeight * dpr);
  atmosphereCanvas.style.width = `${innerWidth}px`;
  atmosphereCanvas.style.height = `${innerHeight}px`;
  atmosphereContext.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (reducedMotion.matches) drawAtmosphere(performance.now(), true, false);
}
function drawAtmosphere(time, staticGlows = false, advanceMotes = true) {
  const width = innerWidth, height = innerHeight;
  const deltaSeconds = advanceMotes && atmosphereLastPaint
    ? Math.max(0, (time - atmosphereLastPaint) / 1000)
    : 0;
  const drawTime = time;
  const burstProgress = motesBurstStarted
    ? Math.max(0, Math.min(1, (drawTime - motesBurstStarted) / pageSparkleDuration))
    : 1;
  const burstScale = motesBurstStarted ? 1 + 0.4 * (1 - burstProgress) : 1;
  atmosphereContext.clearRect(0, 0, width, height);
  glows.forEach(glow => {
    const drift = staticGlows ? 0 : Math.sin(time / 18000 + glow.phase);
    const x = glow.x * width + drift * 24;
    const y = glow.y * height + (staticGlows ? 0 : Math.cos(time / 24000 + glow.phase) * 18);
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
    if (deltaSeconds > 0) {
      mote.y += mote.speed * deltaSeconds / height;
      if (mote.y * height > height + mote.radius * 3) {
        mote.y = -mote.radius * 3 / height;
      }
    }
    const y = mote.y * height;
    const twinkle = 0.45 + (Math.sin(time * Math.PI * 2 / mote.twinklePeriod + mote.phase) + 1) * 0.18;
    const x = mote.x * width + Math.sin(time / 1200 + mote.phase) * mote.sway;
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
    atmosphereLastPaint = time;
    return;
  }
  if (time - atmosphereLastPaint >= 33) {
    drawAtmosphere(time, reducedMotion.matches);
    atmosphereLastPaint = time;
  }
  atmosphereFrame = requestAnimationFrame(animateAtmosphere);
}
function updateAtmosphereVisibility() {
  const isVisible = !!activePage && !document.body.classList.contains('locked');
  document.body.classList.toggle('hero-atmosphere-active', isVisible);
  if (isVisible && !document.hidden && !atmosphereFrame) {
    atmosphereLastPaint = performance.now();
    atmosphereFrame = requestAnimationFrame(animateAtmosphere);
  }
}
addEventListener('resize', resizeAtmosphere, {passive:true});
reducedMotion.addEventListener?.('change', () => {
  if (!document.hidden && document.body.classList.contains('hero-atmosphere-active') && !atmosphereFrame) {
    atmosphereLastPaint = performance.now();
    atmosphereFrame = requestAnimationFrame(animateAtmosphere);
  }
});
resizeAtmosphere();
setActivePage(activePage, false);

// Tên khách có thể đến từ query cũ hoặc metadata của trang mời riêng.
const guestParam = new URLSearchParams(location.search).get('khach') || document.querySelector('meta[name="invited-guest"]')?.content;
const guest = guestParam?.trim().slice(0, 60) || '';
if ($('.guest')) $('.guest').textContent = guest || 'Quý khách';
$('#rName').value = guest;

// Intro tự chạy sau khi ảnh bìa sẵn sàng; nhạc thử phát ngay khi trang mở.
const music = $('#music'), musicBtn = $('#musicBtn');
const play = () => music.play().catch(error => {
  if (error.name === 'NotAllowedError') {
    return;
  }
  if (error.name !== 'AbortError') console.error('Không thể phát nhạc thiệp cưới.', error);
});
const tryPlayMusicFromInteraction = event => {
  if (event.target instanceof Element && event.target.closest('#musicBtn')) return;
  if (music.paused) play();
};
document.addEventListener('pointerdown', tryPlayMusicFromInteraction);
document.addEventListener('click', tryPlayMusicFromInteraction);
document.addEventListener('keydown', event => {
  if (!isEditableTarget(event.target)) tryPlayMusicFromInteraction(event);
});
const updateMusicButton = () => {
  const playing = !music.paused;
  const label = playing ? 'Tắt nhạc' : 'Bật nhạc';
  musicBtn.classList.toggle('is-playing', playing);
  musicBtn.setAttribute('aria-pressed', String(playing));
  musicBtn.setAttribute('aria-label', label);
  musicBtn.title = label;
};
music.addEventListener('play', updateMusicButton);
music.addEventListener('playing', updateMusicButton);
music.addEventListener('pause', updateMusicButton);
music.addEventListener('ended', updateMusicButton);
musicBtn.addEventListener('click', () => {
  if (music.paused) play();
  else music.pause();
});
updateMusicButton();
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
    cancelAnimationFrame(atmosphereFrame);
    atmosphereFrame = 0;
    atmosphereLastPaint = performance.now();
  } else {
    resumeMusicFromBackground();
    if (document.body.classList.contains('hero-atmosphere-active') && !atmosphereFrame) {
      atmosphereLastPaint = performance.now();
      atmosphereFrame = requestAnimationFrame(animateAtmosphere);
    }
  }
});
window.addEventListener('blur', pauseMusicForBackground);
window.addEventListener('focus', resumeMusicFromBackground);
window.addEventListener('pagehide', pauseMusicForBackground);
const invitationCover = $('#invitationCover');
const introOverlay = $('#introOverlay');
let introStartTimer = 0;
let introFinishTimer = 0;
let introStarted = false;
let introFinished = false;
const finishIntro = () => {
  if (introFinished) return;
  introFinished = true;
  clearTimeout(introStartTimer);
  clearTimeout(introFinishTimer);
  introOverlay.remove();
  document.body.classList.remove('locked');
  document.body.classList.add('cover-ready');
  invitationCover.removeAttribute('aria-hidden');
  invitationCover.tabIndex = 0;
  updateAtmosphereVisibility();
};
const closeMainCover = () => {
  if (!document.body.classList.contains('cover-ready')) return;
  document.body.classList.remove('cover-ready');
  document.body.classList.add('cover-opening');
  invitationCover.classList.add('opening');
  invitationCover.setAttribute('aria-hidden', 'true');
  invitationCover.tabIndex = -1;
  setTimeout(() => {
    invitationCover.classList.add('hide');
    invitationCover.classList.remove('opening');
    document.body.classList.remove('cover-opening');
  }, coverOpenDuration);
};
const startIntro = () => {
  if (introStarted || introFinished) return;
  introStarted = true;
  clearTimeout(introStartTimer);
  introOverlay.classList.add('is-running');
  introFinishTimer = setTimeout(finishIntro, 4300);
};
introOverlay.addEventListener('click', finishIntro);
introOverlay.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  finishIntro();
});
invitationCover.addEventListener('click', closeMainCover);
invitationCover.addEventListener('keydown', event => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  closeMainCover();
});
let coverTouchStart = null;
invitationCover.addEventListener('touchstart', event => {
  if (!document.body.classList.contains('cover-ready')) return;
  const touch = event.changedTouches[0];
  coverTouchStart = touch ? {x:touch.clientX, y:touch.clientY} : null;
}, {passive:true});
invitationCover.addEventListener('touchend', event => {
  if (!coverTouchStart) return;
  const touch = event.changedTouches[0];
  if (touch) {
    const deltaY = coverTouchStart.y - touch.clientY;
    const deltaX = coverTouchStart.x - touch.clientX;
    if (deltaY >= 50 && Math.abs(deltaY) > Math.abs(deltaX)) closeMainCover();
  }
  coverTouchStart = null;
}, {passive:true});
invitationCover.addEventListener('touchcancel', () => coverTouchStart = null, {passive:true});
introStartTimer = setTimeout(startIntro, 3000);
const introImage = $('#introImage');
const decodeIntroImage = () => {
  if (typeof introImage.decode !== 'function') {
    introImage.addEventListener('load', startIntro, {once:true});
    return;
  }
  const source = introImage.currentSrc;
  if (!source) {
    introImage.addEventListener('load', decodeIntroImage, {once:true});
    return;
  }
  introImage.decode().then(() => {
    if (source === introImage.currentSrc) startIntro();
    else decodeIntroImage();
  }, error => {
    if (introFinished) return;
    if (source !== introImage.currentSrc) {
      if (introImage.complete) decodeIntroImage();
      else introImage.addEventListener('load', decodeIntroImage, {once:true});
      return;
    }
    if (!introImage.complete) {
      introImage.addEventListener('load', decodeIntroImage, {once:true});
      return;
    }
    console.error('Không thể giải mã ảnh bìa phần mở đầu.', error);
  });
};
decodeIntroImage();
play();

const giftDialog = $('#giftDialog');
document.querySelectorAll('.gift-account').forEach(account => {
  const number = account.querySelector('.gift-number');
  if (!number) {
    console.error('Không tìm thấy số tài khoản trong thẻ quà mừng.', account);
    return;
  }

  const copyButton = el('button', {
    type:'button',
    className:'gift-copy-button',
    textContent:'Sao chép'
  });
  copyButton.setAttribute('aria-label', 'Sao chép số tài khoản');
  const copyStatus = el('span', {className:'gift-copy-status'});
  copyStatus.setAttribute('role', 'status');
  copyStatus.setAttribute('aria-live', 'polite');
  number.insertAdjacentElement('afterend', copyButton);
  copyButton.insertAdjacentElement('afterend', copyStatus);
  copyButton.addEventListener('click', async () => {
    const accountNumber = number.textContent.trim();
    if (!accountNumber || /^[•*]+$/.test(accountNumber)) {
      copyStatus.textContent = 'Số tài khoản chưa khả dụng để sao chép.';
      return;
    }
    if (!navigator.clipboard?.writeText) {
      copyStatus.textContent = 'Trình duyệt không hỗ trợ sao chép.';
      return;
    }
    try {
      await navigator.clipboard.writeText(accountNumber);
      copyStatus.textContent = 'Đã sao chép số tài khoản.';
    } catch (error) {
      copyStatus.textContent = 'Không thể sao chép. Vui lòng thử lại.';
      console.error('Không thể sao chép số tài khoản.', error);
    }
  });
});
$('#giftBox').addEventListener('click', () => {
  if (!giftDialog.open) giftDialog.showModal();
});
$('#giftClose').addEventListener('click', () => giftDialog.close());
giftDialog.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  event.preventDefault();
  giftDialog.close();
});
giftDialog.addEventListener('click', event => {
  if (event.target === giftDialog) giftDialog.close();
});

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
let cur = 0, timer = 0, albumHovered = false, albumTouching = false;
const slides = CONFIG.photos.map((src, i) => {
  const f = el('figure');
  const img = el('img', {src, alt:`Ảnh cưới ${i+1}`, loading:'lazy', decoding:'async'});
  img.onerror = () => img.remove();
  f.append(img); $('#albumContent').append(f); return f;
});
const albumDots = $('#albumDots');
const dots = slides.map((slide, i) => {
  const dot = el('button', {type:'button', className:'album-dot'});
  dot.setAttribute('aria-label', `Xem ảnh ${i + 1}`);
  dot.setAttribute('aria-pressed', 'false');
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
$('#backTop').onclick = () => goToPage(0);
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
    if (result?.error === 'invalid_count' && rsvpAttendance.value === 'no') {
      setStatus('is-error', 'Hệ thống nhận hồi âm cần được cập nhật để hỗ trợ lựa chọn không tham dự. Gia đình vui lòng triển khai phiên bản Apps Script mới; dữ liệu của bạn vẫn được giữ lại.');
      return;
    }
    if (!res.ok || result?.ok !== true) throw new Error('RSVP endpoint rejected the response');
    setStatus('is-success', 'Cảm ơn bạn đã gửi hồi âm!');
  } catch (error) {
    const text = error?.name === 'TypeError'
      ? 'Không kết nối được máy chủ hồi âm. Gia đình vui lòng kiểm tra quyền truy cập Web App và phiên bản Apps Script.'
      : error?.name === 'SyntaxError'
        ? 'Máy chủ hồi âm trả về dữ liệu không hợp lệ. Gia đình vui lòng kiểm tra cấu hình Apps Script.'
        : 'Gửi hồi âm chưa thành công. Dữ liệu đã nhập được giữ lại; bạn thử lại giúp nhé.';
    setStatus('is-error', text);
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = submitLabel;
  }
};
