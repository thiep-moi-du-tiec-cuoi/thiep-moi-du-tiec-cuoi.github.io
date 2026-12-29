const RSVP_SHEET_NAME = 'RSVP';
const GUEST_SHEET_NAME = 'KhachMoi';
const GITHUB_OWNER = 'thiep-moi-du-tiec-cuoi';
const GITHUB_REPO = 'thiep-moi-du-tiec-cuoi.github.io';
const INVITATION_URL = 'https://' + GITHUB_OWNER + '.github.io/';
const MAX_NAME_LENGTH = 60;
const MAX_GUEST_LENGTH = 60;
const FIXED_PREVIEW_TITLE = 'Thiệp Mời Dự Tiệc Cưới - Kim Tuyền & Phùng Hiếu';
const FIXED_PREVIEW_DESCRIPTION_PREFIX = 'Trân trọng kính mời ';
const FIXED_PREVIEW_DESCRIPTION_SUFFIX = ' tới dự bữa tiệc chung vui cùng gia đình nhà gái ngày 16 tháng 1 năm 2027';
const OG_IMAGE_URL = 'https://thiep-moi-du-tiec-cuoi.github.io/assets/og-v2.jpg';
const DEPLOY_CHECK_TIMEOUT_MS = 220000;
const DEPLOY_CHECK_INTERVAL_MS = 8000;
const MAX_DEPLOY_CHECK_REQUESTS = 180;

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Tạo link')
    .addItem('Tạo link và tin nhắn mời', 'createGuestLinks')
    .addItem('Kiểm tra lại link', 'recheckGuestLinks')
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

    const results = input.map(function(row, index) {
      const name = row[0].trim();
      const previousLink = row[1].trim();
      if (!name) return [row[1], row[2], row[3]];
      if (!isValidGuestName(name)) {
        return [row[1], row[2], 'Lỗi: tên không hợp lệ (1–60 ký tự; không bắt đầu bằng = + - @)'];
      }

      if (previousLink && /^#(?:ERROR|REF|VALUE|NAME|DIV|N\/A|NULL)/i.test(previousLink)) {
        try {
          const slug = recoverGuestPageByName(name, token, slugsInUse);
          slugsInUse[slug] = true;
          const targetUrl = INVITATION_URL + slug + '/';
          const message = makeInvitationMessage(name, targetUrl);
          return [targetUrl, message, 'Đã sửa lỗi cột B và cập nhật trang hiện có.'];
        } catch (error) {
          return [row[1], row[2], 'Lỗi: không sửa được trang khách - ' + String(error && error.message || error).slice(0, 250)];
        }
      }

      if (previousLink) {
        try {
          const targetUrl = normalizeInvitationUrl(previousLink);
          const slug = slugFromInvitationUrl(targetUrl);
          if (!slug) throw new Error('Không xác định được slug trang từ link cũ.');
          updateGuestPage(name, slug, token);
          const publicTargetUrl = INVITATION_URL + slug + '/';
          const message = makeInvitationMessage(name, publicTargetUrl);
          return [publicTargetUrl, message, 'Đã cập nhật trang khách theo link hiện có.'];
        } catch (error) {
          return [row[1], row[2], 'Lỗi: link cũ không hợp lệ - ' + String(error && error.message || error).slice(0, 200)];
        }
      }

      try {
        const slug = createUniqueGuestPage(name, token, slugsInUse);
        slugsInUse[slug] = true;
        const targetUrl = INVITATION_URL + slug + '/';
        const message = makeInvitationMessage(name, targetUrl);
        return [targetUrl, message, 'Đã tạo trang mời.'];
      } catch (error) {
        return [row[1], row[2], 'Lỗi: ' + String(error && error.message || error).slice(0, 250)];
      }
    });

    sheet.getRange(2, 2, rowCount, 1).setNumberFormat('@').setValues(results.map(function(row) { return [row[0]]; }));
    sheet.getRange(2, 3, rowCount, 2).setNumberFormat('@').setValues(results.map(function(row) { return [row[1], row[2]]; }));
    const successCount = results.filter(function(row) { return row[2].indexOf('Đã tạo trang') === 0; }).length;
    const errorCount = results.filter(function(row) { return row[2].indexOf('Lỗi:') === 0; }).length;
    const updatedCount = results.filter(function(row) { return row[2].indexOf('Đã cập nhật trang khách theo link hiện có.') === 0; }).length;
    const repairedCount = results.filter(function(row) { return row[2].indexOf('Đã sửa lỗi cột B') === 0; }).length;
    const statusValues = results.map(function(row, index) {
      if (index >= input.length) return [''];
      const name = input[index][0].trim();
      const url = String(row[0] || '').trim();
      if (!name) return [input[index][3] || ''];
      if (row[2].indexOf('Lỗi:') === 0) return [row[2]];
      if (/^https:\/\/thiep-moi-du-tiec-cuoi\.github\.io\/[^?#]+\/?$/.test(url)) return ['Đang deploy'];
      return [row[2] || ''];
    });
    sheet.getRange(2, 4, rowCount, 1).setNumberFormat('@').setValues(statusValues);

    const deployedCount = results.filter(function(row) {
      return /^https:\/\/thiep-moi-du-tiec-cuoi\.github\.io\/[^?#]+\/?$/.test(String(row[0] || '').trim());
    }).length;
    SpreadsheetApp.getUi().alert('Hoàn tất: ' + successCount + ' trang mới; ' + updatedCount + ' trang khách đã cập nhật; ' + repairedCount + ' dòng cột B đã sửa; ' + deployedCount + ' link đang kiểm tra deploy; ' + errorCount + ' lỗi. Xem trạng thái ở cột D.');

    verifyGuestLinks(sheet, rowCount, 220000);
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
      updateGuestPage(name, slug, token, existing, indexHtml);
      slugsInUse[slug] = true;
      return slug;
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
        updateGuestPage(name, slug, token, afterConflict, indexHtml);
        slugsInUse[slug] = true;
        return slug;
      }
    }
    throw new Error('GitHub không tạo được trang (HTTP ' + response.getResponseCode() + ').');
  }
  throw new Error('Không tìm được slug trống cho tên khách.');
}

function updateGuestPage(name, slug, token, existingFile, sourceHtml) {
  const path = slug + '/index.html';
  const existing = existingFile || githubContentsRequest('get', path, token);
  if (existing.getResponseCode() !== 200) {
    throw new Error('Không tìm thấy trang hiện có ' + slug + ' (HTTP ' + existing.getResponseCode() + ').');
  }
  const file = JSON.parse(existing.getContentText());
  const rootHtml = sourceHtml || getRootInvitationHtml(token);
  const personalizedHtml = personalizeInvitationHtml(rootHtml, name, slug);
  const payload = {
    message: 'Update invitation page for ' + name,
    content: Utilities.base64Encode(personalizedHtml, Utilities.Charset.UTF_8),
    sha: file.sha
  };
  const response = githubContentsRequest('put', path, token, payload);
  if (response.getResponseCode() !== 200) {
    throw new Error('GitHub không cập nhật được trang (HTTP ' + response.getResponseCode() + ').');
  }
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
  html = html.replace(/<meta\s+name="invited-guest"[^>]*>/gi, '');
  html = html.replace(/<\/head>/i, invitedGuestTag + '\n</head>');
  html = html.replace(/<title>[^<]*<\/title>/i, '<title>' + escapeHtml(FIXED_PREVIEW_TITLE) + '</title>');
  html = html.replace(/(<meta\s+property="og:title"\s+content=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + escapeHtml(FIXED_PREVIEW_TITLE) + suffix;
  });
  const description = FIXED_PREVIEW_DESCRIPTION_PREFIX + name + FIXED_PREVIEW_DESCRIPTION_SUFFIX;
  html = html.replace(/(<meta\s+property="og:description"\s+content=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + escapeHtml(description) + suffix;
  });
  html = html.replace(/(<meta\s+name="description"\s+content=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + escapeHtml(description) + suffix;
  });
  html = html.replace(/(<meta\s+property="og:url"\s+content=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + INVITATION_URL + slug + '/' + suffix;
  });
  html = html.replace(/(<link\s+rel="canonical"\s+href=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + INVITATION_URL + slug + '/' + suffix;
  });
  html = html.replace(/(<meta\s+property="og:image"\s+content=")[^"]*(">)/i, function(match, prefix, suffix) {
    return prefix + OG_IMAGE_URL + suffix;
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
  if (!String(url || '').trim()) return '';
  let normalized;
  try {
    normalized = normalizeInvitationUrl(url);
  } catch (error) {
    return '';
  }
  let remainder;
  if (normalized.indexOf(INVITATION_URL) === 0) {
    remainder = normalized.substring(INVITATION_URL.length).split(/[?#]/)[0];
  } else {
    const oldBase = 'https://nguyenphunghieumomo-prog.github.io/kim-tuyen-phung-hieu/';
    if (normalized.indexOf(oldBase) === 0) remainder = normalized.substring(oldBase.length).split(/[?#]/)[0];
    else return '';
  }
  const slug = remainder.split('/')[0];
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : '';
}

function normalizeInvitationUrl(value) {
  const text = String(value || '').trim();
  const url = /^https?:\/\//i.test(text) ? text : 'https://' + text;
  const parsed = url.match(/^https:\/\/([^/?#]+)(\/[^?#]*)?(?:\?[^#]*)?(?:#.*)?$/i);
  if (!parsed) throw new Error('Dùng link HTTPS hợp lệ.');
  const host = parsed[1].toLowerCase();
  if (host !== GITHUB_OWNER + '.github.io' && host !== 'nguyenphunghieumomo-prog.github.io') {
    throw new Error('Link không thuộc các domain thiệp đã dùng.');
  }
  let path = parsed[2] || '/';
  path = path.replace(/\/{2,}/g, '/');
  if (!/^[a-zA-Z0-9._~!$&'()*+,;=:@%\/-]*$/.test(path)) throw new Error('Đường dẫn link cũ không hợp lệ.');
  return 'https://' + host + (path.replace(/\/$/, '') || '/') + (path === '/' ? '' : '/') + (text.match(/\?[^#]*/)?.[0] || '') + (text.match(/#.*$/)?.[0] || '');
}

function makeInvitationMessage(name, invitationUrl) {
  return 'Thân mời ' + name + ' đến chung vui lễ đám hỏi và vu quy của Kim Tuyền & Phùng Hiếu lúc 10:00, Thứ Bảy ngày 16/01/2027. Xem thiệp và xác nhận tham dự: ' + invitationUrl;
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
    if (data.action === 'guestbook_add') return addGuestbookEntry(data);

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
    const knownErrors = ['invalid_request', 'invalid_json', 'invalid_name', 'invalid_guest', 'invalid_attendance', 'invalid_count', 'spreadsheet_not_found', 'invalid_guestbook_name', 'invalid_guestbook_message'];
    return jsonResponse({ok: false, error: knownErrors.indexOf(message) !== -1 ? message : 'request_failed'});
  } finally {
    if (lock && lock.hasLock()) lock.releaseLock();
  }
}

function doGet(e) {
  const action = e && e.parameter && e.parameter.action;
  if (action !== 'guestbook_list') return jsonResponse({ok: false, error: 'invalid_action'});

  const entries = readGuestbookEntries();
  const callback = String(e.parameter.callback || '');
  if (callback) {
    if (!/^guestbookCallback_[0-9]+_[0-9]+$/.test(callback)) {
      return ContentService.createTextOutput('/* invalid callback */').setMimeType(ContentService.MimeType.JAVASCRIPT);
    }
    return ContentService
      .createTextOutput(callback + '(' + JSON.stringify({ok: true, entries: entries}) + ');')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return jsonResponse({ok: true, entries: entries});
}

function readGuestbookEntries() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName('SoLuuBut');
  if (!sheet || sheet.getLastRow() < 2) return [];

  const firstRow = Math.max(2, sheet.getLastRow() - 99);
  const rows = sheet.getRange(firstRow, 1, sheet.getLastRow() - firstRow + 1, 3).getValues();
  return rows.reverse().map(function(row) {
    return {
      time: row[0] instanceof Date ? Utilities.formatDate(row[0], Session.getScriptTimeZone(), 'HH:mm dd/MM/yyyy') : '',
      name: String(row[1] || ''),
      message: String(row[2] || '')
    };
  });
}

function addGuestbookEntry(data) {
  const name = validateText(data.name, 60, 'guestbook_name');
  const rawMessage = typeof data.message === 'string' ? data.message.trim() : '';
  if (!rawMessage || rawMessage.length > 500 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(rawMessage)) {
    throw new Error('invalid_guestbook_message');
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error('spreadsheet_not_found');
    const sheet = spreadsheet.getSheetByName('SoLuuBut') || spreadsheet.insertSheet('SoLuuBut');
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, 3).setValues([['Thời gian', 'Người ghi', 'Lời chúc']]);
    }
    sheet.getRange('B:C').setNumberFormat('@');
    sheet.appendRow([new Date(), name, rawMessage]);
    return jsonResponse({ok: true});
  } finally {
    lock.releaseLock();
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

function recoverGuestPageByName(name, token, slugsInUse) {
  const baseSlug = slugifyGuestName(name) || 'khach-moi';
  const path = baseSlug + '/index.html';
  const existing = githubContentsRequest('get', path, token);
  if (existing.getResponseCode() === 200) {
    updateGuestPage(name, baseSlug, token, existing);
    return baseSlug;
  }
  if (existing.getResponseCode() !== 404) {
    throw new Error('GitHub kiểm tra trang hiện có thất bại (HTTP ' + existing.getResponseCode() + ').');
  }
  return createUniqueGuestPage(name, token, slugsInUse);
}

function recheckGuestLinks() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = spreadsheet.getSheetByName(GUEST_SHEET_NAME);
  if (!sheet) {
    SpreadsheetApp.getUi().alert('Chưa có tab KhachMoi.');
    return;
  }
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    SpreadsheetApp.getUi().alert('Chưa có link khách trong tab KhachMoi.');
    return;
  }
  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  try {
    verifyGuestLinks(sheet, lastRow - 1, DEPLOY_CHECK_TIMEOUT_MS);
  } finally {
    lock.releaseLock();
  }
}

function verifyGuestLinks(sheet, rowCount, timeoutMs) {
  if (!rowCount) return;
  const names = sheet.getRange(2, 1, rowCount, 1).getDisplayValues();
  const links = sheet.getRange(2, 2, rowCount, 1).getDisplayValues();
  const statuses = sheet.getRange(2, 4, rowCount, 1).getDisplayValues();
  const pending = [];

  for (let i = 0; i < rowCount; i++) {
    const url = String(links[i][0] || '').trim();
    const status = String(statuses[i][0] || '').trim();
    if (status === 'Đang deploy' && /^https:\/\/thiep-moi-du-tiec-cuoi\.github\.io\/[^?#]+\/?$/.test(url)) {
      pending.push({index: i, name: names[i][0].trim(), url: url});
    }
  }

  const started = Date.now();
  let requestCount = 0;
  while (pending.length && Date.now() - started < timeoutMs && requestCount < MAX_DEPLOY_CHECK_REQUESTS) {
    for (let i = pending.length - 1; i >= 0 && requestCount < MAX_DEPLOY_CHECK_REQUESTS; i--) {
      if (Date.now() - started >= timeoutMs) break;
      const item = pending[i];
      requestCount++;
      if (isGuestPageReady(item.url, item.name)) {
        sheet.getRange(item.index + 2, 4).setNumberFormat('@').setValue('Sẵn sàng gửi');
        pending.splice(i, 1);
      }
    }
    if (pending.length && Date.now() - started < timeoutMs && requestCount < MAX_DEPLOY_CHECK_REQUESTS) {
      Utilities.sleep(DEPLOY_CHECK_INTERVAL_MS);
    }
  }
}

function isGuestPageReady(url, name) {
  try {
    const separator = url.indexOf('?') === -1 ? '?' : '&';
    const response = UrlFetchApp.fetch(url + separator + 'deploycheck=' + Date.now(), {
      muteHttpExceptions: true,
      followRedirects: true,
      headers: {'Cache-Control': 'no-cache'}
    });
    if (response.getResponseCode() !== 200) return false;

    const html = response.getContentText();
    const fixedTitle = 'Thiệp Mời Dự Tiệc Cưới - Kim Tuyền &amp; Phùng Hiếu';
    const ogTitle = extractMetaContent(html, 'property', 'og:title');
    const ogDescription = extractMetaContent(html, 'property', 'og:description');
    const ogImage = extractMetaContent(html, 'property', 'og:image');
    const expectedDescription = 'Trân trọng kính mời ' + escapeHtml(name) + ' tới dự bữa tiệc chung vui cùng gia đình nhà gái ngày 16 tháng 1 năm 2027';
    return ogTitle === fixedTitle && ogDescription === expectedDescription && ogImage === OG_IMAGE_URL;
  } catch (error) {
    return false;
  }
}

function extractMetaContent(html, attribute, value) {
  const metaTags = html.match(/<meta\b[^>]*>/gi) || [];
  for (let i = 0; i < metaTags.length; i++) {
    const tag = metaTags[i];
    const lowerTag = tag.toLowerCase();
    const attributeName = attribute.toLowerCase() + '=';
    const attributeIndex = lowerTag.indexOf(attributeName);
    if (attributeIndex === -1) continue;
    let cursor = attributeIndex + attributeName.length;
    while (cursor < tag.length && /\s/.test(tag[cursor])) cursor++;
    const quote = tag[cursor];
    if (quote !== '"' && quote !== "'") continue;
    const attributeEnd = tag.indexOf(quote, cursor + 1);
    if (attributeEnd === -1 || tag.slice(cursor + 1, attributeEnd) !== value) continue;
    const contentIndex = lowerTag.indexOf('content=', attributeEnd);
    if (contentIndex === -1) continue;
    cursor = contentIndex + 'content='.length;
    while (cursor < tag.length && /\s/.test(tag[cursor])) cursor++;
    const contentQuote = tag[cursor];
    if (contentQuote !== '"' && contentQuote !== "'") continue;
    const contentEnd = tag.indexOf(contentQuote, cursor + 1);
    if (contentEnd !== -1) return tag.slice(cursor + 1, contentEnd);
  }
  return '';
}
