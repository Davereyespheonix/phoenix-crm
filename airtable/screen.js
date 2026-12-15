// Sanctions pre-screen. A first filter, not a replacement for trade counsel.
const cfg = input.config();
const T = { companies: 'tblrZ2OYhHp239c1x', contacts: 'tblr8dckcWwldLzM9', screening: 'tblCE62WFsA3sedKf' };
const F = {
  coName: 'fldPlBvEeIjUvN2dp', coCountry: 'fldF1PuFeqahb71xE', coStatus: 'fldskQDme2QcBWagR', coStage: 'fldLbzKPDwTAUJSfH', coContacts: 'fldACzjC4ObY6DJqk',
  ctName: 'fld5lsYil6y7T0dGp', ctCountry: 'flddfo0FJNszHjzig', ctStatus: 'fldaWs3Y7eXpG0ZIv', ctCompany: 'fldgxltnkTos1RSlw',
  sName: 'fldzXVm7bTqtktVbg', sType: 'fldxv6lAlIHsYoCZs', sCountry: 'fldz6N50Sqo1HRJgw', sResult: 'fldu4Qhzt5beV1nlM', sReasons: 'fld5QNCfrI61SbCcS', sMatches: 'fldatoMZCqhVmhWfL', sSource: 'flde6FrZ4Lb7kpK2x', sCompany: 'fldEHbZ0CmFib6NI1',
};
const BASE = 'https://www.treasury.gov/ofac/downloads';
const BLOCKED = { CU: 'Cuba', IR: 'Iran', KP: 'North Korea' };
const BLOCKED_REGIONS = ['crimea', 'donetsk', 'luhansk', 'sevastopol'];
const REVIEW = { RU: 'Russia', BY: 'Belarus', VE: 'Venezuela', SY: 'Syria', MM: 'Myanmar', AF: 'Afghanistan', SD: 'Sudan', SS: 'South Sudan', LY: 'Libya', IQ: 'Iraq', LB: 'Lebanon', YE: 'Yemen', SO: 'Somalia', CF: 'Central African Republic', CD: 'Democratic Republic of the Congo', ML: 'Mali', NI: 'Nicaragua', ZW: 'Zimbabwe' };
const ALIASES = { 'cuba': 'CU', 'iran': 'IR', 'islamic republic of iran': 'IR', 'north korea': 'KP', "korea, democratic people's republic of": 'KP', 'dprk': 'KP', 'russia': 'RU', 'russian federation': 'RU', 'belarus': 'BY', 'venezuela': 'VE', 'syria': 'SY', 'syrian arab republic': 'SY', 'myanmar': 'MM', 'burma': 'MM', 'afghanistan': 'AF', 'sudan': 'SD', 'south sudan': 'SS', 'libya': 'LY', 'iraq': 'IQ', 'lebanon': 'LB', 'yemen': 'YE', 'somalia': 'SO', 'central african republic': 'CF', 'democratic republic of the congo': 'CD', 'congo, democratic republic': 'CD', 'mali': 'ML', 'nicaragua': 'NI', 'zimbabwe': 'ZW' };
const SUFFIXES = new Set('LLC INC INCORPORATED CORP CORPORATION CO COMPANY LTD LIMITED PLC SA SAS SARL SRL SPA GMBH AG KG BV NV AB AS OY LLP LP PTE PTY PVT JSC OJSC CJSC PJSC OOO ZAO OAO FZE FZCO FZC DMCC EST TRADING GROUP HOLDING HOLDINGS INTERNATIONAL INTL THE DE CV SAB LTDA SL'.split(' '));

function countryCode(c) { c = (c || '').trim(); return /^[A-Za-z]{2}$/.test(c) ? c.toUpperCase() : (ALIASES[c.toLowerCase()] || ''); }
function checkCountry(country) {
  const code = countryCode(country), loc = (country || '').toLowerCase();
  if (BLOCKED_REGIONS.some(r => loc.includes(r))) return { result: 'Blocked', reason: 'located in sanctioned region' };
  if (BLOCKED[code]) return { result: 'Blocked', reason: 'comprehensively sanctioned country: ' + BLOCKED[code] };
  if (REVIEW[code]) return { result: 'Review', reason: 'country under sanctions programs: ' + REVIEW[code] };
  return { result: 'Clear' };
}
function normalizeName(name) {
  return (name || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\./g, '').replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9 ]+/g, ' ').split(/\s+/).filter(t => t && !SUFFIXES.has(t)).join(' ');
}
function jaroWinkler(a, b) {
  if (a === b) return 1;
  if (!a || !b) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false), bm = new Array(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
    if (!bm[j] && a[i] === b[j]) { am[i] = bm[j] = true; m++; break; }
  }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < a.length; i++) if (am[i]) { while (!bm[k]) k++; if (a[i] !== b[k]) t++; k++; }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let p = 0;
  while (p < 4 && a[p] === b[p]) p++;
  return jaro + p * 0.1 * (1 - jaro);
}
function similarity(na, nb) {
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const ta = new Set(na.split(' ').filter(t => t.length > 1)), tb = new Set(nb.split(' ').filter(t => t.length > 1));
  const inter = [...ta].filter(t => tb.has(t)).length, union = new Set([...ta, ...tb]).size || 1;
  return Math.max(inter / union, jaroWinkler([...ta].sort().join(' '), [...tb].sort().join(' ')));
}
function findMatches(name, list) {
  const n = normalizeName(name);
  if (n.length < 3) return [];
  const first = n.split(' ')[0], out = [];
  for (const e of list) {
    if (!e.norm || (e.norm[0] !== n[0] && !e.norm.includes(first))) continue;
    const score = similarity(n, e.norm);
    if (score >= 0.9) out.push({ e, score });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 5);
}
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cell.trim()); cell = ''; }
    else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r' && ch !== '\u001a') cell += ch;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(r => r.length > 1);
}
const nul = s => (!s || s === '-0-' ? '' : s);
function buildEntries(prim, alt, source) {
  const out = [], meta = new Map();
  for (const r of prim) { const name = nul(r[1]); if (!name) continue; const m = { program: nul(r[3]) }; meta.set(r[0], m); out.push({ id: r[0], name, program: m.program, source, norm: normalizeName(name) }); }
  for (const r of alt) { const m = meta.get(r[0]), name = nul(r[3]); if (m && name) out.push({ id: r[0], name, program: m.program, source: source + ' (alias)', norm: normalizeName(name) }); }
  return out;
}
async function loadList() {
  const get = async p => { const res = await fetch(BASE + p); if (!res.ok) throw new Error('OFAC download failed (' + res.status + ') for ' + p); return parseCsv(await res.text()); };
  const [a, b, c, d] = await Promise.all([get('/sdn.csv'), get('/alt.csv'), get('/consolidated/cons_prim.csv'), get('/consolidated/cons_alt.csv')]);
  const list = [...buildEntries(a, b, 'SDN'), ...buildEntries(c, d, 'Consolidated')];
  if (list.length < 1000) throw new Error('OFAC list looks incomplete (' + list.length + ' entries); refusing to screen against it.');
  return { list, note: 'OFAC SDN + Consolidated, ' + list.length + ' names, fetched ' + new Date().toISOString() };
}
const RANK = { 'Clear': 0, 'Review': 1, 'Blocked': 2 };
const worst = rs => rs.reduce((w, r) => (RANK[r] > RANK[w] ? r : w), 'Clear');

let loaded = null, loadError = '';
try { loaded = await loadList(); } catch (e) { loadError = e.message; }

function screen(name, country) {
  const c = checkCountry(country);
  let result, reasons = [], matches = '';
  if (!loaded) {
    // Fail closed: nothing is cleared when the list could not be checked.
    result = c.result === 'Blocked' ? 'Blocked' : 'Review';
    if (c.reason) reasons.push(c.reason);
    reasons.push('OFAC list unavailable, name not checked: ' + loadError);
  } else {
    const m = findMatches(name, loaded.list);
    result = c.result;
    if (c.reason) reasons.push(c.reason);
    if (m.length) {
      if (result === 'Clear') result = 'Review';
      reasons.push('possible OFAC match: ' + m.map(x => x.e.name + ' (' + x.e.program + ', ' + Math.round(x.score * 100) + '%)').join('; '));
      matches = m.map(x => x.e.name + ' [' + x.e.source + ' #' + x.e.id + ', ' + x.e.program + '] ' + Math.round(x.score * 100) + '%').join(' | ');
    }
    if (!country && result === 'Clear') reasons.push('note: no country on file, country rules not applied');
  }
  return { result, reasons: reasons.join('; '), matches };
}

const companies = base.getTable(T.companies), contacts = base.getTable(T.contacts), screening = base.getTable(T.screening);
const source = loaded ? loaded.note : 'unavailable';
const logs = [], results = [];
let companyId = cfg.companyId || '';

if (cfg.contactId) {
  // Contact mode: screen one contact, then raise (never lower) the company status.
  const ct = await contacts.selectRecordAsync(cfg.contactId);
  if (!ct) throw new Error('Contact not found');
  const link = ct.getCellValue(F.ctCompany) || [];
  companyId = link.length ? link[0].id : '';
  const co = companyId ? await companies.selectRecordAsync(companyId) : null;
  const country = ct.getCellValueAsString(F.ctCountry) || (co ? co.getCellValueAsString(F.coCountry) : '');
  const r = screen(ct.getCellValueAsString(F.ctName), country);
  await contacts.updateRecordAsync(ct.id, { [F.ctStatus]: { name: r.result } });
  const log = { [F.sName]: ct.getCellValueAsString(F.ctName), [F.sType]: { name: 'Contact' }, [F.sCountry]: country, [F.sResult]: { name: r.result }, [F.sReasons]: r.reasons, [F.sMatches]: r.matches, [F.sSource]: source };
  if (companyId) log[F.sCompany] = [{ id: companyId }];
  logs.push({ fields: log });
  results.push(r.result);
  if (co) {
    const cur = co.getCellValueAsString(F.coStatus);
    if (RANK[cur] !== undefined && RANK[r.result] > RANK[cur]) {
      const upd = { [F.coStatus]: { name: r.result } };
      if (r.result === 'Blocked') upd[F.coStage] = { name: 'Blocked' };
      await companies.updateRecordAsync(co.id, upd);
    }
  }
} else {
  // Company mode: screen the company and every linked contact.
  const co = await companies.selectRecordAsync(companyId);
  if (!co) throw new Error('Company not found');
  const coCountry = co.getCellValueAsString(F.coCountry);
  const r = screen(co.getCellValueAsString(F.coName), coCountry);
  results.push(r.result);
  logs.push({ fields: { [F.sName]: co.getCellValueAsString(F.coName), [F.sType]: { name: 'Company' }, [F.sCountry]: coCountry, [F.sResult]: { name: r.result }, [F.sReasons]: r.reasons, [F.sMatches]: r.matches, [F.sSource]: source, [F.sCompany]: [{ id: co.id }] } });
  for (const l of (co.getCellValue(F.coContacts) || [])) {
    const ct = await contacts.selectRecordAsync(l.id);
    if (!ct) continue;
    const country = ct.getCellValueAsString(F.ctCountry) || coCountry;
    const cr = screen(ct.getCellValueAsString(F.ctName), country);
    results.push(cr.result);
    await contacts.updateRecordAsync(ct.id, { [F.ctStatus]: { name: cr.result } });
    logs.push({ fields: { [F.sName]: ct.getCellValueAsString(F.ctName), [F.sType]: { name: 'Contact' }, [F.sCountry]: country, [F.sResult]: { name: cr.result }, [F.sReasons]: cr.reasons, [F.sMatches]: cr.matches, [F.sSource]: source, [F.sCompany]: [{ id: co.id }] } });
  }
  const overall = worst(results);
  const upd = { [F.coStatus]: { name: overall } };
  const stage = co.getCellValueAsString(F.coStage);
  if (overall === 'Blocked') upd[F.coStage] = { name: 'Blocked' };
  else if (overall === 'Clear' && (!stage || stage === 'New')) upd[F.coStage] = { name: 'Screened' };
  await companies.updateRecordAsync(co.id, upd);
}
while (logs.length) await screening.createRecordsAsync(logs.splice(0, 50));
output.set('result', worst(results));
