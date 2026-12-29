(() => {
  const form = document.querySelector('#guestbookForm');
  const nameInput = document.querySelector('#guestbookName');
  const messageInput = document.querySelector('#guestbookMessage');
  const status = document.querySelector('#guestbookStatus');
  const entries = document.querySelector('#guestbookEntries');
  const submitButton = document.querySelector('#guestbookSubmit');
  const endpoint = CONFIG.rsvpUrl;
  const maxEntries = 100;

  function showEntries(list) {
    entries.replaceChildren();
    if (!Array.isArray(list) || list.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'guestbook-empty';
      empty.textContent = 'Chưa có lời chúc nào. Hãy là người đầu tiên gửi lời chúc!';
      entries.append(empty);
      return;
    }

    list.slice(0, maxEntries).forEach(entry => {
      const card = document.createElement('article');
      card.className = 'guestbook-entry';
      const header = document.createElement('div');
      header.className = 'guestbook-entry-head';
      const author = document.createElement('span');
      author.textContent = entry.name || 'Khách mời';
      const time = document.createElement('time');
      time.textContent = entry.time || '';
      header.append(author, time);
      const message = document.createElement('p');
      message.textContent = entry.message || '';
      card.append(header, message);
      entries.append(card);
    });
  }

  function loadEntries() {
    if (!endpoint) {
      entries.textContent = 'Sổ lưu bút chưa được kết nối.';
      return;
    }

    const callback = `guestbookCallback_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
    const script = document.createElement('script');
    const cleanup = () => {
      delete window[callback];
      script.remove();
    };
    const timeout = window.setTimeout(() => {
      cleanup();
      if (!entries.childElementCount) entries.textContent = 'Chưa tải được lời chúc. Vui lòng tải lại trang.';
    }, 15000);

    window[callback] = result => {
      window.clearTimeout(timeout);
      cleanup();
      if (!result || result.ok !== true) {
        entries.textContent = 'Chưa tải được lời chúc.';
        return;
      }
      showEntries(result.entries);
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      cleanup();
      entries.textContent = 'Chưa tải được lời chúc. Vui lòng tải lại trang.';
    };
    script.src = `${endpoint}?action=guestbook_list&callback=${encodeURIComponent(callback)}&t=${Date.now()}`;
    document.head.append(script);
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const name = nameInput.value.trim();
    const message = messageInput.value.trim();
    if (!name || !message) return;
    if (!endpoint) {
      status.textContent = 'Sổ lưu bút chưa được kết nối.';
      return;
    }

    submitButton.disabled = true;
    status.textContent = 'Đang gửi lời chúc…';
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'text/plain;charset=utf-8'},
        body: JSON.stringify({action: 'guestbook_add', name, message})
      });
      const result = await response.json();
      if (!response.ok || result.ok !== true) throw new Error('guestbook_write_failed');
      form.reset();
      status.textContent = 'Đã lưu lời chúc. Cảm ơn bạn!';
      loadEntries();
    } catch (error) {
      status.textContent = 'Chưa gửi được lời chúc. Bạn thử lại giúp nhé.';
    } finally {
      submitButton.disabled = false;
    }
  });

  loadEntries();
})();
