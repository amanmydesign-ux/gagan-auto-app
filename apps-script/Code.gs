/**
 * Gagan Auto Centre - Google Sheets backend
 * -----------------------------------------
 * Paste this file into Extensions → Apps Script of a new Google Sheet.
 * Then run `setup` once and deploy as a Web app (see README.md).
 *
 * What it does:
 *  - Stores all app data in this Google Sheet (one tab per table).
 *  - Saves vehicle photos to Google Drive.
 *  - Sends WhatsApp messages through the Meta WhatsApp Cloud API.
 *  - Every night at 12 AM saves a full JSON backup to
 *    <backup folder>/<Year>/<Month>/<Date>/ in Google Drive.
 *  - Emails a new PIN to the owner of this Sheet when someone forgets theirs.
 */

const TABLES = {
  cases: ['id', 'caseNo', 'status', 'createdAt', 'ownerName', 'whatsapp', 'vehicleName', 'vehicleNo', 'mechanicCode', 'partsTotal', 'labourTotal', 'discount', 'grandTotal', 'paid', 'due', 'billNo', 'billedAt', 'billedBy', 'completedAt', 'completedBy', 'createdBy', 'notes', 'photo', 'labour', 'updatedAt'],
  items: ['id', 'caseId', 'name', 'qty', 'rate', 'mechanicCode', 'addedBy', 'addedAt', 'deleted', 'updatedAt'],
  payments: ['id', 'caseId', 'amount', 'mode', 'kind', 'status', 'note', 'receivedBy', 'receivedAt', 'approvedBy', 'approvedAt', 'updatedAt'],
  mechanics: ['id', 'code', 'name', 'active', 'sharePercent', 'updatedAt'],
  users: ['id', 'name', 'role', 'pinHash', 'mustChangePin', 'updatedAt'],
  settings: ['id', 'businessName', 'tagline', 'address', 'phone', 'gstin', 'billFooter', 'backupPath', 'requireAdminPinForBill', 'logo', 'updatedAt'],
};
const SHEET_NAMES = { cases: 'Cases', items: 'Items', payments: 'Payments', mechanics: 'Mechanics', users: 'Users', settings: 'Settings' };
const DATE_KEYS = ['createdAt', 'billedAt', 'completedAt', 'addedAt', 'receivedAt', 'approvedAt', 'updatedAt'];
const PROPS = PropertiesService.getScriptProperties();
const DEFAULT_PIN = '1234';

// ---------- HTTP entry points ----------

function doGet() {
  return json_({ ok: true, app: 'Gagan Auto backend', time: new Date().toISOString() });
}

function doPost(e) {
  try {
    const req = JSON.parse(e.postData.contents);
    const fn = ACTIONS[req.action];
    if (!fn) throw new Error('Unknown action ' + req.action);
    return json_(Object.assign({ ok: true }, fn(req)));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

const ACTIONS = {
  pull: function (req) {
    auth_(req.auth);
    return snapshot_();
  },

  push: function (req) {
    const user = auth_(req.auth);
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      applyOps_(user, req.ops || []);
    } finally {
      lock.releaseLock();
    }
    return snapshot_();
  },

  setPin: function (req) {
    const user = auth_(req.auth);
    if (user.role !== 'admin' && req.userId !== user.id) throw new Error('Only an admin can change another user\'s PIN');
    if (!/^[0-9a-f]{64}$/.test(req.newHash)) throw new Error('Bad PIN');
    writeRecords_('users', [{ id: req.userId, pinHash: req.newHash, mustChangePin: false, updatedAt: Date.now() }]);
    return {};
  },

  resetPin: function (req) {
    const users = readTable_('users');
    const u = users.filter(function (x) { return x.id === req.userId; })[0];
    if (!u) throw new Error('Unknown user');
    const cache = CacheService.getScriptCache();
    if (cache.get('reset_' + u.id)) throw new Error('A new PIN was emailed a few minutes ago. Please check the inbox.');
    let pin;
    do { pin = String(Math.floor(1000 + Math.random() * 9000)); } while (pin === DEFAULT_PIN);
    writeRecords_('users', [{ id: u.id, pinHash: pinHash_(u.id, pin), mustChangePin: true, updatedAt: Date.now() }]);
    const to = ownerEmail_();
    const s = settings_();
    MailApp.sendEmail({
      to: to,
      subject: s.businessName + ' app: new PIN for ' + u.name,
      body: 'A new PIN was requested for ' + u.name + ' (' + u.role + ').\n\nTemporary PIN: ' + pin +
        '\n\nLog in with it, and the app will ask to set a new PIN.\nIf you did not ask for this, you can ignore it or change the PIN from Settings.',
    });
    cache.put('reset_' + u.id, '1', 300);
    return { sentTo: to.replace(/^(.{2}).*(@.*)$/, '$1***$2') };
  },

  saveWhatsApp: function (req) {
    const user = auth_(req.auth);
    if (user.role !== 'admin') throw new Error('Admins only');
    const c = req.config || {};
    const map = { token: 'WA_TOKEN', phoneId: 'WA_PHONE_ID', apiVersion: 'WA_API_VERSION', lang: 'WA_LANG', tplBill: 'WA_TPL_BILL', tplPayment: 'WA_TPL_PAYMENT', tplReminder: 'WA_TPL_REMINDER' };
    Object.keys(map).forEach(function (k) {
      if (c[k] !== undefined && String(c[k]).trim() !== '') PROPS.setProperty(map[k], String(c[k]).trim());
    });
    return {};
  },

  whatsapp: function (req) {
    auth_(req.auth);
    const results = (req.messages || []).map(function (m) {
      try {
        waSend_(m);
        logWa_(m, 'sent', '');
        return { caseId: m.caseId, ok: true };
      } catch (err) {
        logWa_(m, 'failed', String(err.message || err));
        return { caseId: m.caseId, ok: false, error: String(err.message || err) };
      }
    });
    return { results: results };
  },

  backupNow: function (req) {
    const user = auth_(req.auth);
    if (user.role !== 'admin') throw new Error('Admins only');
    return { file: backup_() };
  },
};

// ---------- One-time setup and the nightly job ----------

/** Run this once from the Apps Script editor (select "setup" → Run). */
function setup() {
  Object.keys(TABLES).forEach(sheet_);
  seed_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'nightlyBackup') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('nightlyBackup').timeBased().everyDays(1).atHour(0).nearMinute(0).inTimezone('Asia/Kolkata').create();
  Logger.log('Setup done. Owner email: ' + ownerEmail_() + '. Now deploy as Web app.');
}

/** Runs every night around 12 AM (India time). */
function nightlyBackup() {
  backup_();
}

function backup_() {
  const s = settings_();
  const now = new Date();
  const tz = 'Asia/Kolkata';
  const root = folderByPath_(s.backupPath || 'Gagan Auto/Backups');
  const y = sub_(root, Utilities.formatDate(now, tz, 'yyyy'));
  const m = sub_(y, Utilities.formatDate(now, tz, 'MM-MMMM'));
  const d = sub_(m, Utilities.formatDate(now, tz, 'yyyy-MM-dd'));
  const name = 'gagan-auto-backup-' + Utilities.formatDate(now, tz, 'yyyy-MM-dd_HHmm') + '.json';
  const snap = snapshot_();
  d.createFile(name, JSON.stringify({ exportedAt: now.toISOString(), data: snap.data }, null, 1), 'application/json');
  PROPS.setProperty('LAST_BACKUP', Utilities.formatDate(now, tz, 'dd MMM yyyy, hh:mm a') + ' → ' + (s.backupPath || 'Gagan Auto/Backups'));
  return name;
}

// ---------- Data ----------

function snapshot_() {
  const data = {};
  Object.keys(TABLES).forEach(function (t) {
    if (t !== 'settings') data[t] = readTable_(t);
  });
  data.settings = settings_();
  return {
    data: data,
    meta: {
      ownerEmail: ownerEmail_(),
      waConfigured: !!(PROPS.getProperty('WA_TOKEN') && PROPS.getProperty('WA_PHONE_ID')),
      lastBackup: PROPS.getProperty('LAST_BACKUP') || '',
      serverTime: Date.now(),
    },
  };
}

function settings_() {
  const rows = readTable_('settings');
  const s = rows[0] || {};
  s.id = 'settings';
  return s;
}

function applyOps_(user, ops) {
  const isAdmin = user.role === 'admin';
  const byTable = {};
  const cases = readTable_('cases');
  const caseById = {};
  cases.forEach(function (c) { caseById[c.id] = c; });
  let maxNo = cases.reduce(function (m, c) { return Math.max(m, Number(c.caseNo) || 0); }, 0);
  const payments = readTable_('payments');
  const payById = {};
  payments.forEach(function (p) { payById[p.id] = p; });

  ops.forEach(function (op) {
    const t = op.table;
    const r = op.record;
    if (!TABLES[t] || !r || !r.id) return;
    if (t === 'users') return; // PINs change only through setPin
    if ((t === 'settings' || t === 'mechanics') && !isAdmin) return;

    if (t === 'cases') {
      const old = caseById[r.id];
      if (!old) {
        // Two phones can pick the same next number while offline. Keep numbers unique.
        const taken = cases.some(function (c) { return Number(c.caseNo) === Number(r.caseNo); });
        if (taken || !r.caseNo) r.caseNo = maxNo + 1;
        maxNo = Math.max(maxNo, Number(r.caseNo));
        caseById[r.id] = r;
        cases.push(r);
      } else if (!isAdmin) {
        if (r.status === 'completed' && !(Number(r.due) <= 0)) delete r.status;
        if (r.status === 'open' && old.status !== 'open') delete r.status;
      }
      if (typeof r.photo === 'string' && r.photo.indexOf('data:image') === 0) {
        r.photo = saveImage_(r.photo, 'Photos', 'case-' + (r.caseNo || (old && old.caseNo) || r.id));
      }
    }

    if (t === 'payments' && !isAdmin) {
      const oldP = payById[r.id];
      const isNewAdvance = !oldP && r.kind === 'advance';
      if (r.status === 'approved' && !isNewAdvance && (!oldP || oldP.status !== 'approved')) r.status = 'pending';
      if (r.status === 'rejected') delete r.status;
      if (r.status === 'pending') { delete r.approvedBy; delete r.approvedAt; }
    }

    if (t === 'settings' && typeof r.logo === 'string' && r.logo.indexOf('data:image') === 0) {
      r.logo = saveImage_(r.logo, '', 'logo');
    }

    (byTable[t] = byTable[t] || []).push(r);
  });

  Object.keys(byTable).forEach(function (t) { writeRecords_(t, byTable[t]); });
}

function seed_() {
  if (!readTable_('users').length) {
    writeRecords_('users', [
      { id: 'malkit', name: 'Malkit', role: 'admin', pinHash: pinHash_('malkit', DEFAULT_PIN), mustChangePin: true, updatedAt: Date.now() },
      { id: 'ekmeet', name: 'Ekmeet', role: 'admin', pinHash: pinHash_('ekmeet', DEFAULT_PIN), mustChangePin: true, updatedAt: Date.now() },
      { id: 'manager', name: 'Manager', role: 'manager', pinHash: pinHash_('manager', DEFAULT_PIN), mustChangePin: true, updatedAt: Date.now() },
    ]);
  }
  if (!readTable_('mechanics').length) {
    const list = [];
    for (let i = 1; i <= 10; i++) list.push({ id: 'mech' + i, code: 'M' + (i < 10 ? '0' : '') + i, name: 'Mechanic ' + i, active: true, updatedAt: Date.now() });
    writeRecords_('mechanics', list);
  }
  if (!readTable_('settings').length) {
    writeRecords_('settings', [{
      id: 'settings', businessName: 'Gagan Auto Centre', tagline: 'Vehicle Repairing & Auto Parts', address: '', phone: '', gstin: '',
      billFooter: 'Thank you for choosing Gagan Auto Centre. Drive safe!', backupPath: 'Gagan Auto/Backups', requireAdminPinForBill: true, updatedAt: Date.now(),
    }]);
  }
}

function auth_(a) {
  if (!a || !a.userId) throw new Error('Wrong PIN');
  seed_();
  const u = readTable_('users').filter(function (x) { return x.id === a.userId; })[0];
  if (!u || u.pinHash !== a.pinHash) throw new Error('Wrong PIN');
  return u;
}

// ---------- Sheet helpers ----------

function sheet_(table) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET_NAMES[table]);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAMES[table]);
    sh.getRange(1, 1, 1, TABLES[table].length).setValues([TABLES[table]]).setFontWeight('bold').setBackground('#1f232b').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readTable_(table) {
  const sh = sheet_(table);
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const head = values[0];
  return values.slice(1).filter(function (r) { return r[0] !== ''; }).map(function (row) {
    const o = {};
    head.forEach(function (k, i) {
      let v = row[i];
      if (v === '' || v === null) return;
      if (v instanceof Date) v = v.getTime();
      if (typeof v === 'string' && (v.charAt(0) === '[' || v.charAt(0) === '{')) {
        try { v = JSON.parse(v); } catch (e) { /* keep text */ }
      }
      o[k] = v;
    });
    o.id = String(o.id);
    return o;
  });
}

/** Upserts records by id, keeping fields that a partial update leaves out. */
function writeRecords_(table, records) {
  if (!records.length) return;
  const sh = sheet_(table);
  const values = sh.getDataRange().getValues();
  let head = values[0].map(String);
  records.forEach(function (r) {
    Object.keys(r).forEach(function (k) { if (head.indexOf(k) < 0) head.push(k); });
  });
  const rows = values.slice(1).map(function (r) {
    while (r.length < head.length) r.push('');
    return r;
  });
  const index = {};
  rows.forEach(function (r, i) { index[String(r[0])] = i; });
  records.forEach(function (rec) {
    let i = index[String(rec.id)];
    if (i === undefined) {
      rows.push(head.map(function () { return ''; }));
      i = rows.length - 1;
      index[String(rec.id)] = i;
    }
    Object.keys(rec).forEach(function (k) {
      let v = rec[k];
      if (v === undefined || v === null) v = '';
      else if (typeof v === 'object') v = JSON.stringify(v);
      rows[i][head.indexOf(k)] = v;
    });
  });
  sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#1f232b').setFontColor('#ffffff');
  // A leading ' keeps text as text: phone numbers stay intact and nothing runs as a formula.
  const out = rows.map(function (r) {
    return r.map(function (v) { return typeof v === 'string' && v !== '' ? "'" + v : v; });
  });
  if (out.length) sh.getRange(2, 1, out.length, head.length).setValues(out);
  // Readable date columns next to the raw timestamps are not needed: format raw ones.
  DATE_KEYS.forEach(function (k) {
    const c = head.indexOf(k);
    if (c >= 0 && rows.length) sh.getRange(2, c + 1, rows.length, 1).setNumberFormat('0');
  });
}

// ---------- Drive helpers ----------

function folderByPath_(path) {
  let f = DriveApp.getRootFolder();
  String(path).split('/').map(function (p) { return p.trim(); }).filter(String).forEach(function (p) { f = sub_(f, p); });
  return f;
}

function sub_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : parent.createFolder(name);
}

function saveImage_(dataUrl, subfolder, name) {
  const m = dataUrl.match(/^data:(image\/[a-z+]+);base64,(.*)$/);
  if (!m) return '';
  const s = settings_();
  let folder = folderByPath_((s.backupPath || 'Gagan Auto/Backups').split('/')[0] || 'Gagan Auto');
  if (subfolder) folder = sub_(folder, subfolder);
  const ext = m[1].split('/')[1].replace('jpeg', 'jpg');
  const file = folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name + '.' + ext));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1200';
}

// ---------- WhatsApp (Meta Cloud API) ----------

function waSend_(m) {
  const token = PROPS.getProperty('WA_TOKEN');
  const phoneId = PROPS.getProperty('WA_PHONE_ID');
  if (!token || !phoneId) throw new Error('WhatsApp API is not set up');
  const ver = PROPS.getProperty('WA_API_VERSION') || 'v26.0';
  const base = 'https://graph.facebook.com/' + ver + '/' + phoneId;
  const to = waNumber_(m.to);
  if (to.length < 11) throw new Error('Wrong number ' + m.to);

  let mediaId = '';
  if (m.pdfHtml) mediaId = uploadPdf_(base, token, m.pdfHtml, m.filename || 'bill.pdf');

  const tpl = { bill: PROPS.getProperty('WA_TPL_BILL'), payment: PROPS.getProperty('WA_TPL_PAYMENT'), reminder: PROPS.getProperty('WA_TPL_REMINDER') }[m.kind];
  if (tpl) {
    const components = [{ type: 'body', parameters: (m.params || []).map(function (t) { return { type: 'text', text: String(t) }; }) }];
    if (m.kind === 'bill' && mediaId) components.unshift({ type: 'header', parameters: [{ type: 'document', document: { id: mediaId, filename: m.filename || 'bill.pdf' } }] });
    graph_(base + '/messages', token, { messaging_product: 'whatsapp', to: to, type: 'template', template: { name: tpl, language: { code: PROPS.getProperty('WA_LANG') || 'en' }, components: components } });
  } else {
    graph_(base + '/messages', token, { messaging_product: 'whatsapp', to: to, type: 'text', text: { body: m.text, preview_url: false } });
    if (mediaId) graph_(base + '/messages', token, { messaging_product: 'whatsapp', to: to, type: 'document', document: { id: mediaId, filename: m.filename || 'bill.pdf' } });
  }
}

function graph_(url, token, body) {
  const res = UrlFetchApp.fetch(url, { method: 'post', contentType: 'application/json', headers: { Authorization: 'Bearer ' + token }, payload: JSON.stringify(body), muteHttpExceptions: true });
  const j = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() >= 300) throw new Error((j.error && (j.error.error_user_msg || j.error.message)) || 'HTTP ' + res.getResponseCode());
  return j;
}

function uploadPdf_(base, token, html, filename) {
  // Drive images in the bill are embedded so they show in the PDF.
  html = html.replace(/https:\/\/drive\.google\.com\/thumbnail\?id=([\w-]+)[^"']*/g, function (_, id) {
    try {
      const b = DriveApp.getFileById(id).getBlob();
      return 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
    } catch (e) { return ''; }
  });
  const pdf = Utilities.newBlob(html, 'text/html', 'bill.html').getAs('application/pdf').setName(filename);
  const res = UrlFetchApp.fetch(base + '/media', {
    method: 'post',
    headers: { Authorization: 'Bearer ' + token },
    payload: { messaging_product: 'whatsapp', type: 'application/pdf', file: pdf },
    muteHttpExceptions: true,
  });
  const j = JSON.parse(res.getContentText() || '{}');
  if (!j.id) throw new Error('PDF upload failed: ' + ((j.error && j.error.message) || res.getResponseCode()));
  return j.id;
}

function logWa_(m, status, error) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName('WhatsApp Log');
  if (!sh) {
    sh = ss.insertSheet('WhatsApp Log');
    sh.appendRow(['Time', 'To', 'Type', 'Case', 'Status', 'Error', 'Message']);
    sh.setFrozenRows(1);
  }
  sh.appendRow([new Date(), m.to, m.kind, m.caseId, status, error, String(m.text || '').slice(0, 500)]);
}

// ---------- Small helpers ----------

function waNumber_(raw) {
  const d = String(raw || '').replace(/\D/g, '');
  if (d.length === 10) return '91' + d;
  if (d.length === 11 && d.charAt(0) === '0') return '91' + d.slice(1);
  return d;
}

function pinHash_(userId, pin) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'gagan:' + userId + ':' + pin, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function ownerEmail_() {
  try { return SpreadsheetApp.getActive().getOwner().getEmail(); } catch (e) { return Session.getEffectiveUser().getEmail(); }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
