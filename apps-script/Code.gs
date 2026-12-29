const RSVP_SHEET_NAME = 'RSVP';
const GUEST_SHEET_NAME = 'KhachMoi';
const GITHUB_OWNER = 'thiep-moi-du-tiec-cuoi';
const GITHUB_REPO = 'thiep-moi-du-tiec-cuoi.github.io';
const INVITATION_URL = 'https://' + GITHUB_OWNER + '.github.io/';
const MAX_NAME_LENGTH = 60;
const MAX_GUEST_LENGTH = 60;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Tạo link')
    .addItem('Tạo link và tin nhắn mời', 'createGuestLinks')
    .addToUi();
}

function createGuestLinks() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(GUEST_SHEET_NAME) || spreadsheet.insertSheet(GUEST_SHEET_NAME);
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);

  try {
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, 4).setValues([['Tên khách', 'Link mời', 'Tin nhắn mời', 'Trạng thái']]);
      SpreadsheetApp.getUi().alert('Đã tạo tab KhachMoi. Nhập tên khách từ dòng 2 cột A, rồi chạy lại Tạo link → Tạo link và tin nhắn mời.');
      return;
    }

    const lastRow = sheet.getLastRow();
    sheet.getRange(1, 1, 1, 4).setValues([['Tên khách', 'Link mời', 'Tin nhắn mời', 'Trạng thái']]);
    if (lastRow < 2) {
      SpreadsheetApp.getUi().alert('Nhập tên khách vào cột A từ dòng 2 trở đi.');
      return;
    }

    const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
    if (!token) {
      const names = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
      const statuses = names.map(function(row) { return [row[0].trim() ? 'Lỗi: chưa cấu hình Script Property GITHUB_TOKEN.' : '']; });
      sheet.getRange(2, 4, statuses.length, 1).setNumberFormat('@').setValues(statuses);
      SpreadsheetApp.getUi().alert('Thiếu Script Property GITHUB_TOKEN. Thêm Fine-grained token có quyền Contents: Read and write cho repository ' + GITHUB_REPO + '.');
      return;
    }

    const rowCount = lastRow - 1;
    const input = sheet.getRange(2, 1, rowCount, 4).getDisplayValues();
    const slugsInUse = Object.create(null);
    input.forEach(function(row) {
      const slug = slugFromInvitationUrl(row[1]);
      if (slug) slugsInUse[slug] = true;
    });

    const results = input.map(function(row) {
      const name = row[0].trim();
      const previousLink = row[1].trim();
      if (!name) return [row[1], row[2], row[3]];
      if (!isValidGuestName(name)) {
        return [previousLink, row[2], 'Lỗi: tên không hợp lệ (1–60 ký tự; không bắt đầu bằng = + - @)'];
      }
      if (previousLink) {
        return [previousLink, row[2], 'Đã có link; giữ nguyên, không tạo lại.'];
      }

      try {
        const slug = createUniqueGuestPage(name, token, slugsInUse);
        slugsInUse[slug] = true;
        const link = INVITATION_URL + slug + '/';
        const message = 'Thân mời ' + name + ' đến chung vui lễ đám hỏi và vu quy của Kim Tuyền & Phùng Hiếu lúc 10:00, Thứ Bảy ngày 16/01/2027. Xem thiệp và xác nhận tham dự: ' + link;
        return [link, message, 'Đã tạo trang mời.'];
      } catch (error) {
        return [previousLink, row[2], 'Lỗi: ' + String(error && error.message || error).slice(0, 250)];
      }
    });

    sheet.getRange(2, 2, rowCount, 3).setNumberFormat('@').setValues(results);
    const successCount = results.filter(function(row) { return row[2].indexOf('Đã tạo trang') === 0; }).length;
    const errorCount = results.filter(function(row) { return row[2].indexOf('Lỗi:') === 0; }).length;
    SpreadsheetApp.getUi().alert('Hoàn tất: ' + successCount + ' trang mới; ' + errorCount + ' lỗi. Xem trạng thái ở cột D.');
  } finally {
    lock.releaseLock();
  }
}

function createUniqueGuestPage(name, token, slugsInUse) {
  const baseSlug = slugifyGuestName(name) || 'khach-moi';
  const indexHtml = getRootInvitationHtml(token);
  for (let suffix = 1; suffix < 10000; suffix++) {
    const slug = baseSlug + (suffix === 1 ? '' : '-' + suffix);
    if (slugsInUse[slug]) continue;
    const path = slug + '/index.html';
    const existing = githubContentsRequest('get', path, token);
    if (existing.getResponseCode() === 200) {
      slugsInUse[slug] = true;
      continue;
    }
    if (existing.getResponseCode() !== 404) {
      throw new Error('GitHub kiểm tra đường dẫn thất bại (HTTP ' + existing.getResponseCode() + ').');
    }

    const personalizedHtml = personalizeInvitationHtml(indexHtml, name, slug);
    const response = githubContentsRequest('put', path, token, {
      message: 'Create invitation page for ' + name,
      content: Utilities.base64Encode(personalizedHtml, Utilities.Charset.UTF_8)
    });
    if (response.getResponseCode() === 201) return slug;
    if (response.getResponseCode() === 409 || response.getResponseCode() === 422) {
      const afterConflict = githubContentsRequest('get', path, token);
      if (afterConflict.getResponseCode() === 200) {
        slugsInUse[slug] = true;
        continue;
      }
    }
    throw new Error('GitHub không tạo được trang (HTTP ' + response.getResponseCode() + ').');
  }
  throw new Error('Không tìm được slug trống cho tên khách.');
}

function getRootInvitationHtml(token) {
  const response = githubContentsRequest('get', 'index.html', token);
  if (response.getResponseCode() !== 200) {
    throw new Error('Không đọc được index.html gốc (HTTP ' + response.getResponseCode() + ').');
  }
  const file = JSON.parse(response.getContentText());
  const bytes = Utilities.base64Decode(String(file.content || '').replace(/\s/g, ''));
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

function personalizeInvitationHtml(sourceHtml, name, slug) {
  const baseTag = '<base href="/">';
  let html = sourceHtml.replace(/<head([^>]*)>/i, '<head$1>\n' + baseTag);
  const invitedGuestTag = '<meta name="invited-guest" content="' + escapeHtml(name) + '">';
  html = html.replace(/<\/head>/i, invitedGuestTag + '\n</head>');
  html = html.replace(/(<meta\s+property="og:title"\s+content=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + escapeHtml('Thân mời ' + name) + suffix;
  });
  html = html.replace(/(<meta\s+property="og:url"\s+content=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + INVITATION_URL + slug + '/' + suffix;
  });
  html = html.replace(/(<link\s+rel="canonical"\s+href=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + INVITATION_URL + slug + '/' + suffix;
  });
  return html;
}

function githubContentsRequest(method, path, token, payload) {
  const options = {
    method: method,
    headers: {
      Authorization: 'Bearer ' + token,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    muteHttpExceptions: true
  };
  if (payload) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return UrlFetchApp.fetch('https://api.github.com/repos/' + GITHUB_OWNER + '/' + GITHUB_REPO + '/contents/' + encodedPath, options);
}

function slugifyGuestName(name) {
  return name.toLowerCase()
    .replace(/đ/g, 'd')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function slugFromInvitationUrl(url) {
  if (url.indexOf(INVITATION_URL) !== 0) return '';
  const remainder = url.substring(INVITATION_URL.length).split(/[?#]/)[0];
  const slug = remainder.split('/')[0];
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : '';
}

function isValidGuestName(name) {
  return name.length > 0 && name.length <= MAX_GUEST_LENGTH && !/^[=+\-@]/.test(name) && !/[\u0000-\u001f\u007f]/.test(name);
}

function escapeHtml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function doPost(e) {
  let lock;
  try {
    const raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 4096) return jsonResponse({ok: false, error: 'invalid_request'});

    const data = JSON.parse(raw);
    const name = validateText(data.name, MAX_NAME_LENGTH, 'name');
    const guest = validateText(data.guest || '', MAX_GUEST_LENGTH, 'guest', true);
    const attend = data.attend;
    const count = data.count;

    if (attend !== 'yes' && attend !== 'no') {
      throw new Error('invalid_attendance');
    }
    if (!Number.isInteger(count) || count < 1 || count > 10) {
      throw new Error('invalid_count');
    }

    lock = LockService.getScriptLock();
    lock.waitLock(10000);

    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error('spreadsheet_not_found');
    const sheet = spreadsheet.getSheetByName(RSVP_SHEET_NAME) || spreadsheet.insertSheet(RSVP_SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['Thời gian', 'Tên', 'Tham dự', 'Số người', 'Tên trên link mời']);
    }
    sheet.appendRow([new Date(), name, attend, count, guest]);
    return jsonResponse({ok: true});
  } catch (error) {
    const message = error && error.message;
    const knownErrors = ['invalid_request', 'invalid_json', 'invalid_name', 'invalid_guest', 'invalid_attendance', 'invalid_count', 'spreadsheet_not_found'];
    return jsonResponse({ok: false, error: knownErrors.indexOf(message) !== -1 ? message : 'request_failed'});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

function validateText(value, maxLength, field, allowEmpty) {
  if (typeof value !== 'string') throw new Error('invalid_' + field);
  const text = value.trim();
  if ((!allowEmpty && !text) || text.length > maxLength || /^[=+\-@]/.test(text) || /[\u0000-\u001f\u007f]/.test(text)) {
    throw new Error('invalid_' + field);
  }
  return text;
}

function jsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
