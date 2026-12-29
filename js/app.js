const $ = s => document.querySelector(s);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);

// Tên khách có thể đến từ query cũ hoặc metadata của trang mời riêng.
const guestParam = new URLSearchParams(location.search).get('khach') || document.querySelector('meta[name="invited-guest"]')?.content;
const guest = guestParam?.trim().slice(0, 60) || '';
$('.guest').textContent = guest || 'Quý khách';
if (guest) $('#wName').value = guest;
$('#coverPhoto').src = CONFIG.coverPhoto;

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
  } else {
    startGlitter();
    resumeMusicFromBackground();
  }
});
window.addEventListener('blur', pauseMusicForBackground);
window.addEventListener('focus', resumeMusicFromBackground);
window.addEventListener('pagehide', pauseMusicForBackground);
$('#open').onclick = () => {
  $('.card').classList.add('opening');
  setTimeout(() => $('#cover').classList.add('hide'), 850);
  document.body.classList.remove('locked');
  musicBtn.disabled = false;
  play();
};

// Hiện nội dung và làm khung hoa văn sáng nhẹ khi cuộn tới.
if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, {threshold:0.12, rootMargin:'0px 0px -30px 0px'});
  document.querySelectorAll('main section:not(.photo-cover)').forEach(section => {
    section.classList.add('reveal');
    revealObserver.observe(section);
  });
}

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
  $('#countdown').innerHTML = parts.map(([v,l]) => `<div><b>${v}</b>${l}</div>`).join('');
}
tick(); setInterval(tick, 1000);

// Lịch tháng 01/2027 (ngày 1 là thứ Sáu)
['T2','T3','T4','T5','T6','T7','CN', ...Array(4).fill(''), ...Array.from({length:31}, (_,i) => i+1)]
  .forEach(d => $('#calendar').append(el('span', {textContent:d, className: d === 16 ? 'day' : ''})));

// Album 3D: bấm nút, bấm ảnh, vuốt, tự chuyển
let cur = 0, timer;
const slides = CONFIG.photos.map((src, i) => {
  const f = el('figure', {textContent:`Thêm ảnh ${src}`});
  const img = el('img', {src, alt:`Ảnh cưới ${i+1}`, loading:'lazy', decoding:'async'});
  img.onerror = () => img.remove();
  f.append(img); $('#album').append(f); return f;
});
const viewer = $('#photoViewer'), viewerImage = $('#viewerImage');
function showPhoto(i) {
  cur = (i + slides.length) % slides.length;
  viewerImage.src = CONFIG.photos[cur];
  viewerImage.alt = `Ảnh cưới ${cur + 1}`;
  $('#viewerCaption').textContent = `Ảnh ${cur + 1} / ${slides.length}`;
}
function openViewer(i) {
  showPhoto(i);
  if (!viewer.open) viewer.showModal();
}
slides.forEach((slide, i) => { slide.onclick = () => openViewer(i); });
function go(i) {
  const n = slides.length; cur = (i+n)%n;
  slides.forEach((f, k) => {
    let d = (k - cur + n) % n; if (d > n/2) d -= n;
    f.style.transform = `translateX(${d*90}px) scale(${1-Math.abs(d)*.14}) rotateY(${-d*22}deg)`;
    f.style.zIndex = 10 - Math.abs(d);
    f.style.opacity = Math.abs(d) > 2 ? 0 : 1 - Math.abs(d)*.25;
  });
  clearInterval(timer); timer = setInterval(() => go(cur+1), 4000);
}
$('#prev').onclick = () => go(cur-1); $('#next').onclick = () => go(cur+1);
$('#photoClose').onclick = () => viewer.close();
$('#photoPrev').onclick = () => showPhoto(cur - 1);
$('#photoNext').onclick = () => showPhoto(cur + 1);
let albumX = null, suppressAlbumClick = false;
$('#album').ontouchstart = e => albumX = e.touches[0].clientX;
$('#album').ontouchend = e => {
  if (albumX === null) return;
  const dx = e.changedTouches[0].clientX - albumX;
  if (Math.abs(dx) > 40) {
    suppressAlbumClick = true;
    go(cur + (dx < 0 ? 1 : -1));
    setTimeout(() => { suppressAlbumClick = false; }, 0);
  }
  albumX = null;
};
slides.forEach((slide, i) => {
  slide.onclick = () => { if (!suppressAlbumClick) openViewer(i); };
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

// Địa điểm + bản đồ
CONFIG.places.forEach(p => {
  const q = encodeURIComponent(p.address);
  const directionsUrl = p.mapsUrl || `https://www.google.com/maps/search/?api=1&query=${q}`;
  $('#places').insertAdjacentHTML('beforeend', `<div class="place"><h3>${p.name}</h3><p>${p.address || 'Sẽ cập nhật'}</p>` +
    (p.address ? `<iframe loading="lazy" title="${p.name}" src="https://maps.google.com/maps?q=${q}&output=embed"></iframe><a target="_blank" rel="noopener" href="${directionsUrl}">Chỉ đường</a>` : '') + '</div>');
});

CONFIG.timeline.forEach(([t, n]) => $('#timeline').insertAdjacentHTML('beforeend', `<li><b>${t}</b><span>${n}</span></li>`));

// Lưu bút: đồng bộ qua Firebase Realtime Database; chỉ hiển thị bằng textContent.
function showWish(w) {
  if (!w || typeof w.name !== 'string' || typeof w.text !== 'string') return;
  const li = el('li'); li.append(el('b', {textContent:w.name}), el('p', {textContent:w.text})); $('#wishes').prepend(li);
}
const wishMsg = $('#wishMsg');
const dbBase = CONFIG.dbUrl.replace(/\/$/, '');
async function loadWishes() {
  if (!dbBase) {
    wishMsg.textContent = 'Sổ lưu bút đang chờ cấu hình Firebase.';
    return;
  }
  try {
    const url = `${dbBase}/wishes.json?orderBy=%22$key%22&limitToLast=50`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Firebase HTTP ${res.status}`);
    const data = await res.json();
    if (data && typeof data === 'object') Object.values(data).forEach(showWish);
  } catch {
    wishMsg.textContent = 'Chưa tải được sổ lưu bút. Vui lòng thử lại sau.';
  }
}
loadWishes();
$('#wishForm').onsubmit = async e => {
  e.preventDefault();
  const w = {name:$('#wName').value.trim(), text:$('#wText').value.trim()};
  if (!w.name || !w.text) return;
  if (!dbBase) {
    wishMsg.textContent = 'Chưa gửi được: thiệp chưa kết nối Firebase.';
    return;
  }
  const submitButton = $('#wishForm button[type="submit"]') || $('#wishForm button');
  submitButton.disabled = true;
  wishMsg.textContent = 'Đang gửi lời chúc…';
  try {
    const res = await fetch(`${dbBase}/wishes.json`, {
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...w, time:Date.now()})
    });
    if (!res.ok) throw new Error(`Firebase HTTP ${res.status}`);
    showWish(w);
    $('#wText').value = '';
    wishMsg.textContent = 'Đã gửi lời chúc. Cảm ơn bạn!';
  } catch {
    wishMsg.textContent = 'Chưa gửi được lời chúc. Vui lòng thử lại sau.';
  } finally {
    submitButton.disabled = false;
  }
};

// Xác nhận tham dự
$('#rsvpBtn').onclick = () => { $('#rName').value = ''; $('#rCount').value = '1'; $('#rMsg').textContent = ''; $('#rsvp').showModal(); };
$('#rClose').onclick = () => $('#rsvp').close();
$('#rsvpForm').onsubmit = async e => {
  e.preventDefault();
  const form = $('#rsvpForm'), msg = $('#rMsg'), name = $('#rName').value.trim();
  if (!name) return;
  if (!CONFIG.rsvpUrl) { msg.textContent = 'Chưa gửi được: thiệp chưa kết nối nơi nhận phản hồi.'; return; }
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  msg.textContent = 'Đang gửi…';
  try {
    const res = await fetch(CONFIG.rsvpUrl, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({name, attend:$('#rAttend').value, count:Number($('#rCount').value), guest})
    });
    const result = await res.json();
    if (!res.ok || result?.ok !== true) throw new Error('RSVP endpoint rejected the response');
    msg.textContent = 'Đã gửi xác nhận. Cảm ơn bạn!';
  } catch { msg.textContent = 'Chưa gửi được, bạn thử lại giúp nhé.'; }
  finally { submitButton.disabled = false; }
};
