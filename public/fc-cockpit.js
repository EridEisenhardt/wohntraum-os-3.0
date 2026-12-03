/* ============================================================================
   fc-cockpit.js — kompaktes, read-only Finanz-Cockpit für Einbettung (GF-Dashboard)
   Rechenlogik 1:1 übernommen aus controlling-finanzcockpit.html (Firmen-Cockpit).
   Quelle bleibt dort; hier wird nur gelesen und angezeigt. Keine Bearbeitung.
   Nutzung:
     await FC.load();                         // Daten laden (einmalig)
     FC.render(el, {sicht:{art,wert}, sz});   // in Container el rendern
   ========================================================================== */
(function () {
  const SB = window.supabase.createClient(
    'https://jqzxctfqvcwbctpjksvg.supabase.co',
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpxenhjdGZxdmN3YmN0cGprc3ZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIxMzA0MzIsImV4cCI6MjA5NzcwNjQzMn0.RKIbZxJdusKWWPjBJqlxZ8e1m8So02UslOg55YRsn3o'
  );

  /* ---------- Helfer ---------- */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const r2 = v => Math.round((Number(v) || 0) * 100) / 100;
  const eur = v => v == null || isNaN(v) ? '–' : (Math.round(Number(v)) || 0).toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 0 }) + ' €';
  const pz = v => v == null || !isFinite(v) ? '–' : (v * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' %';
  const iso = d => { const x = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return x.toISOString().slice(0, 10); };
  const pd = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const dmy = s => s ? String(s).slice(8, 10) + '.' + String(s).slice(5, 7) + '.' + String(s).slice(0, 4) : '–';
  const addD = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); };
  const addM = (s, n, tag) => { const d = pd(s); const t = tag || d.getDate(); const z = new Date(d.getFullYear(), d.getMonth() + n, 1, 12); const last = new Date(z.getFullYear(), z.getMonth() + 1, 0, 12).getDate(); z.setDate(Math.min(t, last)); return iso(z); };
  const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const vz = v => v < 0 ? 'neg' : '';

  const HEUTE = iso(new Date());
  const ENDE = (() => { const d = pd(HEUTE); return iso(new Date(d.getFullYear(), d.getMonth() + 12, 0, 12)); })();
  const IVM = { 'monatlich': 1, 'zweimonatlich': 2, 'quartalsweise': 3, 'halbjährlich': 6, 'jährlich': 12 };

  /* ---------- Daten ---------- */
  let MA = [], MAG = 0, LOHN = [], ZS = [], KS = [], FI = [], GES = [], OBJ = [], IST = null, GELADEN = false, PLANOBJ = [];

  /* Plan-Cashflow je Objekt (Logik wie Cashflow-Übersicht, alles p.a.) */
  const TF = { monatlich: 12, zweimonatlich: 6, vierteljaehrlich: 4, halbjaehrlich: 2, jaehrlich: 1 };
  const nrm = s => (s || '').toLowerCase().replace(/[()]/g, '').replace(/\s+/g, ' ').trim();
  function planAufbauen(ap, wz) {
    const isLoan = z => /darlehen|kredit|annuit|tilgung|bankrate/i.test(z.zweck || '');
    const betrieb = {};
    (wz || []).filter(z => z.aktiv !== false && !isLoan(z)).forEach(z => {
      const a = (Number(z.betrag) || 0) * (TF[(z.turnus || '').toLowerCase()] || 1); if (!a) return;
      const oc = nrm(z.objekt); if (!oc) return; betrieb[oc] = (betrieb[oc] || 0) + a;
    });
    PLANOBJ = (ap || []).map(o => {
      const miete = Number(o.kaltmiete_ist) || 0, bank = Number(o.kapitaldienst_eur) || 0, bk = betrieb[nrm(o.kennung)] || 0;
      return { kennung: o.kennung, gesName: o.eigentuemer || '(ohne Gesellschaft)', ges: gesAusName(o.eigentuemer || ''), miete: miete, betrieb: bk, bank: bank, ergebnis: miete - bk - bank };
    });
  }

  const gesName = k => { const g = GES.find(x => x.kuerzel === k); return g ? g.name : k || ''; };
  const gesText = k => k ? k + ' – ' + gesName(k) : '';
  function gesAusName(n) { n = String(n || '').toLowerCase(); if (!n) return ''; if (/^eric eisenhardt/.test(n)) return 'EE'; if (/rheinhessen/.test(n)) return 'WT'; if (/kibo/.test(n)) return 'KiBo'; if (/wonnegau/.test(n)) return 'WW'; if (/anders ?macher/.test(n)) return 'Andersmacher'; if (/fly with aly/.test(n)) return 'FwA'; if (/weinstra/.test(n)) return 'E&A'; return ''; }
  const objText = k => { const o = OBJ.find(x => x.kz === k); return o ? o.kz + ' – ' + (o.strasse || '') : k || ''; };

  async function load() {
    if (GELADEN) return true;
    const J = Number(HEUTE.slice(0, 4));
    const [z, k, f, g, o, l, ma, ap, wz] = await Promise.all([
      SB.from('fc_zahlungsstroeme').select('*'),
      SB.from('fc_kontostaende').select('*'),
      SB.from('fc_finanzierungen').select('*'),
      SB.from('ges_gesellschaften').select('kuerzel,name,art'),
      SB.from('obj_objekte').select('kz,strasse,gesellschaft,status').order('kz'),
      SB.from('personal_matrix').select('*').in('jahr', [J - 1, J]),
      SB.rpc('fc_mietausfall_vj'),
      SB.from('assetmgmt_portfolio').select('kennung,eigentuemer,status,kaltmiete_ist,kapitaldienst_eur'),
      SB.from('wiederkehrende_zahlungen').select('objekt,gesellschaft,betrag,turnus,zweck,aktiv')
    ]);
    if (z.error || k.error || f.error) { return { error: (z.error || k.error || f.error).message }; }
    LOHN = (l && l.data) || []; MA = (ma && !ma.error && ma.data) || [];
    { const so = MA.reduce((a, x) => a + Number(x.soll), 0), is = MA.reduce((a, x) => a + Number(x.ist), 0); MAG = so > 0 ? Math.max(0, 1 - is / so) : 0; }
    ZS = z.data || []; KS = k.data || []; FI = f.data || [];
    planAufbauen(ap.error ? [] : (ap.data || []), wz.error ? [] : (wz.data || []));
    GES = (g.data || []).sort((a, b) => a.kuerzel.localeCompare(b.kuerzel, 'de'));
    OBJ = (o.data || []).filter(x => x.kz !== 'TEST').sort((a, b) => a.kz.localeCompare(b.kz, 'de', { numeric: true }));
    GELADEN = true;
    istLaden();
    return true;
  }

  /* Ist-Zahlen aus den Kontoumsätzen (laufendes Jahr) */
  async function istLaden() {
    if (IST !== null) return; const j = HEUTE.slice(0, 4);
    try {
      const { data, error } = await SB.from('os_docs').select('pfad,tx:data->tx').eq('app', 'oc').like('pfad', 'buchungen/%_' + j + '-%'); if (error) throw error;
      const eigene = new Set(KS.map(x => x.iban).filter(Boolean)); const L = [];
      for (const d of data || []) { const m = d.pfad.match(/^buchungen\/(.+)_(\d{4}-\d{2})$/); if (!m) continue; const key = m[1], kk = KS.find(x => x.iban === key);
        const ges = kk ? kk.gesellschaft : (/kibo/i.test(key) ? 'KiBo' : ''), obj = kk ? kk.objekt || '' : '';
        for (const t of d.tx || []) { const b = Number(t.b) || 0; if (!b || (t.i && eigene.has(t.i)) || t.k === 'intern' || t.k === 'ignore') continue; L.push({ m: m[2], b, ges, obj }); } }
      IST = L;
    } catch (e) { IST = []; }
  }

  /* ---------- Vorschau: Zahlungsströme und Finanzierungen auflösen ---------- */
  const maQuote = obj => { const x = MA.find(m => m.objekt === obj); if (x && Number(x.soll) > 0) return Math.max(0, Number(x.ausfall_pct) / 100); return MAG; };
  const brutto = z => r2((Number(z.betrag_netto) || 0) * (1 + (Number(z.ust_satz) || 0) / 100));

  function zsZahlungen(z) { const out = []; if (z.erledigt || !z.naechste_faelligkeit) return out;
    const sg = z.typ === 'Einnahme' ? 1 : -1, b = brutto(z), netto = Number(z.betrag_netto) || 0;
    const erg = z.typ === 'Einnahme' ? netto : (z.vorsteuerabzug ? netto : b);
    const basis = { ges: z.gesellschaft, obj: z.objekt || '', kat: z.kategorie || '', st: z.status || 'fix', w: z.status === 'Pipeline' ? (z.wahrscheinlichkeit != null ? z.wahrscheinlichkeit : 50) / 100 : 1, intern: !!z.konzernintern, proj: z.projekt || '', bez: z.bezeichnung, typ: z.typ, src: 'zs', id: z.id };
    const end = z.enddatum && z.enddatum < ENDE ? z.enddatum : ENDE; let d = z.naechste_faelligkeit, n = 0; const tag = Number(d.slice(8, 10));
    const q = z.typ === 'Einnahme' && z.kategorie === 'Mieten' ? maQuote(z.objekt) : 0;
    while (d <= end && n < 400) { out.push(Object.assign({ d: d < HEUTE ? HEUTE : d, ueber: d < HEUTE, b: sg * b, e: sg * erg }, basis));
      if (q > 0) out.push(Object.assign({}, basis, { d: d < HEUTE ? HEUTE : d, b: -r2(b * q), e: -r2(erg * q), typ: 'Ausgabe', bez: 'Mietausfall ' + (z.objekt || '') + ' (' + pz(q) + ' laut Vorjahr)', ausfall: true })); n++;
      if (z.intervall === 'einmalig') break; d = z.intervall === 'wöchentlich' ? addD(d, 7) : addM(d, IVM[z.intervall] || 1, tag); }
    return out; }

  function fiZahlungen(f) { const out = []; if (f.aktiv === false) return out;
    const sg = f.richtung === 'vergeben' ? 1 : -1, z = (Number(f.zinssatz) || 0) / 100; let rest = Number(f.restschuld != null ? f.restschuld : f.betrag) || 0; if (rest <= 0) return out;
    const basis = { ges: f.gesellschaft, obj: f.objekt || '', kat: 'Finanzierung', st: 'fix', w: 1, intern: !!f.konzernintern, proj: f.projekt || '', bez: (f.richtung === 'vergeben' ? 'Darlehen an ' : 'Darlehen ') + f.geber, typ: f.richtung === 'vergeben' ? 'Einnahme' : 'Ausgabe', src: 'fi', id: f.id };
    const ende = f.rueckzahlungsdatum || null, schritt = IVM[f.rate_intervall] || 1;
    const push = (d, zins, tilg, extra) => out.push(Object.assign({ d: d < HEUTE ? HEUTE : d, ueber: d < HEUTE, b: sg * r2(zins + tilg), e: sg * r2(zins), zins: r2(zins), tilg: r2(tilg) }, basis, extra || {}));
    let d = f.naechste_faelligkeit || addM(HEUTE, 1, 28); const tag = Number(d.slice(8, 10)); let letzt = HEUTE, n = 0;
    if (f.tilgung === 'Rate' && Number(f.rate) > 0) {
      while (d <= ENDE && (!ende || d < ende) && rest > 0.005 && n < 400) { const zins = f.zinszahlung === 'laufend' ? rest * z * schritt / 12 : 0; const tilg = Math.min(rest, Math.max(0, Number(f.rate) - zins)); rest -= tilg; push(d, zins, tilg); letzt = d; n++; d = addM(d, schritt, tag); } }
    else if (f.zinszahlung === 'laufend' && z > 0) {
      while (d <= ENDE && (!ende || d < ende) && n < 400) { push(d, rest * z * schritt / 12, 0); letzt = d; n++; d = addM(d, schritt, tag); } }
    if (ende && ende <= ENDE && rest > 0.005) { const jahre = Math.max(0, (pd(ende) - pd(letzt > HEUTE ? letzt : HEUTE)) / 31536e6); const zins = f.zinszahlung === 'endfällig' ? rest * z * jahre : 0; push(ende, zins, rest, { rueck: true }); }
    const gg = f.konzernintern ? gesAusName(f.geber) : ''; if (gg && gg !== f.gesellschaft) { out.slice().forEach(x => out.push(Object.assign({}, x, { ges: gg, obj: '', b: -x.b, e: -x.e, typ: x.typ === 'Ausgabe' ? 'Einnahme' : 'Ausgabe', bez: 'Darlehen an ' + gesName(f.gesellschaft), spiegel: true }))); }
    return out; }

  function lohnPlan() { const G = {}; for (const r of LOHN) { const g = gesAusName(r.unternehmen); if (!g) continue; for (let m = 1; m <= 12; m++) { const v = Number(r['m' + m]); if (!r['m' + m] && r['m' + m] !== 0) continue; const k = r.jahr + '-' + String(m).padStart(2, '0'); if (k >= HEUTE.slice(0, 7)) continue; (G[g] = G[g] || {})[k] = (G[g][k] || 0) + (v || 0); } }
    return Object.keys(G).sort().map(g => { const M = Object.keys(G[g]).sort(); const letzt = M[M.length - 1]; const drei = [0, 1, 2].map(i => addM(letzt + '-01', -i, 1).slice(0, 7)); const sum = drei.reduce((a, k) => a + (G[g][k] || 0), 0);
      return { ges: g, monat: r2(sum / 3), letzt, von: drei[2], monate: G[g] }; }).filter(x => x.monat > 0); }
  function lohnZahlungen() { const out = []; for (const p of lohnPlan()) { let d = addM(p.letzt + '-01', 1, 28); while (d <= ENDE) { if (d >= HEUTE) out.push({ d, b: -p.monat, e: -p.monat, ges: p.ges, obj: '', kat: 'Personal', st: 'fix', w: 1, intern: false, proj: '', bez: 'Personalkosten laut Lohnkosten', typ: 'Ausgabe', src: 'lohn' }); d = addM(d, 1, 28); } } return out; }

  let SZ = 'geplant', SICHT = { art: 'gesamt', wert: '' };
  let ISTMETRIC = 'saldo', PLANMETRIC = 'ergebnis', LASTEL = null, LASTOPTS = null;
  const faktor = x => x.st === 'fix' ? 1 : x.st === 'geplant' ? (SZ === 'fix' ? 0 : 1) : (SZ === 'alle' ? x.w : 0);
  const inSicht = x => SICHT.art === 'gesamt' ? !x.intern : SICHT.art === 'ges' ? x.ges === SICHT.wert : x.obj === SICHT.wert;
  function alleZahlungen() { return ZS.flatMap(zsZahlungen).concat(FI.flatMap(fiZahlungen)).concat(lohnZahlungen()); }
  function zahlungen() { return alleZahlungen().filter(inSicht).map(x => Object.assign({}, x, { fb: x.b * faktor(x), fe: x.e * faktor(x) })).filter(x => x.fb !== 0 || x.fe !== 0); }
  const ksSicht = () => KS.filter(k => k.aktiv !== false && (SICHT.art === 'gesamt' || (SICHT.art === 'ges' ? k.gesellschaft === SICHT.wert : k.objekt === SICHT.wert)));

  /* ---------- Kennzahlen ---------- */
  function rechnen() { const Z = zahlungen().sort((a, b) => a.d < b.d ? -1 : 1), K = ksSicht(); const start = r2(K.reduce((s, k) => s + (Number(k.saldo) || 0), 0));
    const tage = {}; for (const x of Z) tage[x.d] = (tage[x.d] || 0) + x.fb; let saldo = start, min13 = { w: start, d: HEUTE }, min12 = { w: start, d: HEUTE }; const bis13 = addD(HEUTE, 90);
    for (let d = HEUTE; d <= ENDE; d = addD(d, 1)) { saldo += tage[d] || 0; if (d <= bis13 && saldo < min13.w) min13 = { w: saldo, d }; if (saldo < min12.w) min12 = { w: saldo, d }; }
    const M = []; let s = start; let m0 = HEUTE.slice(0, 7); for (let i = 0; i < 12; i++) { const mk = addM(m0 + '-01', i, 1).slice(0, 7); const L = Z.filter(x => x.d.slice(0, 7) === mk); const ein = L.filter(x => x.fb > 0 || x.ausfall).reduce((a, x) => a + x.fb, 0), aus = L.filter(x => x.fb < 0 && !x.ausfall).reduce((a, x) => a + x.fb, 0); const erg = L.filter(x => x.kat !== 'Steuern').reduce((a, x) => a + x.fe, 0); s += ein + aus; M.push({ m: mk, ein, aus, saldo: s, erg }); }
    const fixAus = Z.filter(x => x.st === 'fix' && x.fe < 0 && !x.ausfall && x.kat !== 'Steuern' && !x.rueck); const fixkosten = -fixAus.reduce((a, x) => a + x.fe, 0) / 12;
    const abfluss = -Z.filter(x => x.st === 'fix' && x.fb < 0 && !x.ausfall && !x.rueck).reduce((a, x) => a + x.fb, 0) / 12;
    const steuern = -Z.filter(x => x.kat === 'Steuern' && x.fb < 0).reduce((a, x) => a + x.fb, 0);
    const rueckz = -Z.filter(x => x.rueck && x.fb < 0).reduce((a, x) => a + x.fb, 0);
    const ausfall = -Z.filter(x => x.ausfall).reduce((a, x) => a + x.fe, 0);
    const umsatz = Z.filter(x => x.typ === 'Einnahme' && x.src === 'zs').reduce((a, x) => a + x.fe, 0) - ausfall; const ergebnis = M.reduce((a, m) => a + m.erg, 0);
    const gesichert = Z.filter(x => x.typ === 'Einnahme' && x.src === 'zs' && x.st === 'fix').reduce((a, x) => a + x.b, 0);
    const ueber = Z.filter(x => x.ueber && x.typ === 'Einnahme' && x.src === 'zs'); const pipe = alleZahlungen().filter(x => inSicht(x) && x.st === 'Pipeline' && x.typ === 'Einnahme').reduce((a, x) => a + x.e * x.w, 0);
    const fin = Z.filter(x => x.src === 'fi'); const finZins = fin.reduce((a, x) => a + (x.zins || 0), 0), finTilg = fin.reduce((a, x) => a + (x.tilg || 0), 0);
    return { ausfall, Z, K, start, min13, min12, M, fixkosten, abfluss, steuern, rueckz, umsatz, ergebnis, gesichert, ueber, pipe, finZins, finTilg }; }

  function projekte() { const P = {}; const add = (p, f) => { if (!p) return; (P[p] = P[p] || { ein: 0, aus: 0, ein0: 0, aus0: 0, fin: 0, von: '', bis: '' }); f(P[p]); };
    for (const z of ZS) { if (!z.projekt || !inSicht({ ges: z.gesellschaft, obj: z.objekt || '', intern: z.konzernintern })) continue; const b = brutto(z), d = z.naechste_faelligkeit || '';
      const n = z.intervall === 'einmalig' ? 1 : zsZahlungen(z).length; add(z.projekt, p => { if (z.typ === 'Einnahme') { p.ein += b * n; if (z.erledigt) p.ein0 += b; } else { p.aus += b * n; if (z.erledigt) p.aus0 += b; } if (d && (!p.von || d < p.von)) p.von = d; if (d && d > p.bis) p.bis = d; }); }
    for (const f of FI) { if (!f.projekt || f.aktiv === false) continue; add(f.projekt, p => { p.fin += Number(f.restschuld != null ? f.restschuld : f.betrag) || 0; }); }
    const L = Object.keys(P).sort((a, b) => a.localeCompare(b, 'de'));
    let h = '<div class="fc-card"><div class="fc-ch">Projekte · gebundenes Kapital & Rendite</div>';
    if (!L.length) return h + '<div class="fc-leer">Noch keine Projekte. In Zahlungsströmen und Finanzierungen das Feld Projekt ausfüllen.</div></div>';
    h += '<div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Projekt</th><th class="n">Gebundenes Kapital</th><th class="n">Einnahmen erw.</th><th class="n">Ausgaben erw.</th><th class="n">Erw. Gewinn</th><th class="n">Rendite p.a.</th></tr></thead><tbody>';
    for (const k of L) { const p = P[k]; const kap = Math.max(0, p.aus0 - p.ein0 - p.fin); const gew = p.ein - p.aus; const jahre = p.von && p.bis ? Math.max(1 / 12, (pd(p.bis) - pd(p.von)) / 31536e6) : 1;
      h += '<tr><td>' + esc(k) + '</td><td class="n">' + eur(kap) + '</td><td class="n">' + eur(p.ein) + '</td><td class="n">' + eur(p.aus) + '</td><td class="n ' + vz(gew) + '">' + eur(gew) + '</td><td class="n">' + (kap > 0 ? pz(gew / kap / jahre) : '–') + '</td></tr>'; }
    return h + '</tbody></table></div></div>'; }

  function planIst(R) { const j = HEUTE.slice(0, 4), mH = Number(HEUTE.slice(5, 7));
    const planMonat = ZS.filter(z => z.typ === 'Einnahme' && !z.erledigt && z.intervall !== 'einmalig' && z.status === 'fix' && inSicht({ ges: z.gesellschaft, obj: z.objekt || '', intern: z.konzernintern })).reduce((a, z) => a + (Number(z.betrag_netto) || 0) * (z.intervall === 'wöchentlich' ? 52 / 12 : 1 / (IVM[z.intervall] || 1)), 0);
    let h = '<div class="fc-card"><div class="fc-ch">Umsatz ' + j + ': Plan gegen Ist</div>';
    if (!IST) return h + '<div class="fc-leer">Ist-Zahlen aus den Kontoumsätzen werden geladen …</div></div>';
    const I = IST.filter(x => SICHT.art === 'gesamt' || (SICHT.art === 'ges' ? x.ges === SICHT.wert : x.obj === SICHT.wert));
    h += '<div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Monat</th><th class="n">Plan Einn.</th><th class="n">Ist Einn.</th><th class="n">Abw.</th><th class="n">Ist Ausg.</th></tr></thead><tbody>';
    let sp = 0, si = 0, sa = 0; for (let m = 1; m <= 12; m++) { const mk = j + '-' + String(m).padStart(2, '0'); const ein = I.filter(x => x.m === mk && x.b > 0).reduce((a, x) => a + x.b, 0), aus = I.filter(x => x.m === mk && x.b < 0).reduce((a, x) => a + x.b, 0); const vorbei = m <= mH;
      if (vorbei) { sp += planMonat; si += ein; sa += aus; }
      h += '<tr><td>' + MON[m - 1] + '</td><td class="n">' + eur(planMonat) + '</td><td class="n">' + (vorbei ? eur(ein) : '') + '</td><td class="n ' + (vorbei ? vz(ein - planMonat) : '') + '">' + (vorbei ? eur(ein - planMonat) : '') + '</td><td class="n neg">' + (vorbei ? eur(aus) : '') + '</td></tr>'; }
    h += '<tr class="fc-sum"><td>Bis ' + MON[mH - 1] + '</td><td class="n">' + eur(sp) + '</td><td class="n">' + eur(si) + '</td><td class="n ' + vz(si - sp) + '">' + eur(si - sp) + '</td><td class="n">' + eur(sa) + '</td></tr></tbody></table></div>';
    return h + '<div class="fc-sub">Plan: heutige wiederkehrende Einnahmen (fix) je Monat. Ist: Kontoumsätze ohne Umbuchungen. Laufender Monat unvollständig.</div></div>'; }

  function darlehen(R) {
    const FF = FI.filter(f => f.aktiv !== false && (SICHT.art === 'gesamt' ? !f.konzernintern : SICHT.art === 'ges' ? f.gesellschaft === SICHT.wert || (f.konzernintern && gesAusName(f.geber) === SICHT.wert) : f.objekt === SICHT.wert) && ((f.rueckzahlungsdatum && f.rueckzahlungsdatum <= ENDE) || (f.zinsbindung_bis && f.zinsbindung_bis <= ENDE))).sort((a, b) => String(a.rueckzahlungsdatum || a.zinsbindung_bis).localeCompare(String(b.rueckzahlungsdatum || b.zinsbindung_bis)));
    let h = '<div class="fc-card"><div class="fc-ch">Darlehen: fällig oder Zinsbindung endet in 12 Monaten</div>';
    if (!FF.length) return h + '<div class="fc-leer">Keine.</div></div>';
    h += '<div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Geber</th><th>Gesellschaft</th><th>Objekt</th><th class="n">Restschuld</th><th>Rückzahlung</th><th>Zinsbindung bis</th></tr></thead><tbody>';
    h += FF.map(f => '<tr><td>' + esc(f.geber) + (f.konzernintern ? ' <span class="fc-pill">konzernintern</span>' : '') + '</td><td>' + esc(f.gesellschaft) + '</td><td>' + esc(f.objekt || '') + '</td><td class="n">' + eur(f.restschuld) + '</td><td>' + (f.rueckzahlungsdatum && f.rueckzahlungsdatum <= ENDE ? '<span class="fc-pill ' + (f.rueckzahlungsdatum < HEUTE ? 'p-neg' : 'p-warn') + '">' + dmy(f.rueckzahlungsdatum) + '</span>' : dmy(f.rueckzahlungsdatum)) + '</td><td>' + (f.zinsbindung_bis && f.zinsbindung_bis <= ENDE ? '<span class="fc-pill p-warn">' + dmy(f.zinsbindung_bis) + '</span>' : dmy(f.zinsbindung_bis)) + '</td></tr>').join('');
    return h + '</tbody></table></div></div>'; }

  const kpi = (l, w, s, cls, haupt) => '<div class="fc-kpi' + (haupt ? ' haupt' : '') + '"><div class="l">' + esc(l) + '</div><div class="w ' + (cls || '') + '">' + w + '</div>' + (s ? '<div class="s">' + s + '</div>' : '') + '</div>';
  const sichtLabel = () => SICHT.art === 'ges' ? gesText(SICHT.wert) : 'Gesamt (konsolidiert, ohne konzerninterne Zahlungen)';
  const szLabel = () => SZ === 'fix' ? 'Nur fix' : SZ === 'geplant' ? 'Fix und geplant' : 'Fix, geplant und Pipeline (gewichtet)';

  /* ---------- Soll/Ist Einnahmen + Ist je Immobilie/Gesellschaft ---------- */
  function planMonatSicht() {
    return ZS.filter(z => z.typ === 'Einnahme' && !z.erledigt && z.intervall !== 'einmalig' && z.status === 'fix' && inSicht({ ges: z.gesellschaft, obj: z.objekt || '', intern: z.konzernintern }))
      .reduce((a, z) => a + (Number(z.betrag_netto) || 0) * (z.intervall === 'wöchentlich' ? 52 / 12 : 1 / (IVM[z.intervall] || 1)), 0);
  }
  function sollIstEinnahmen() {
    const j = HEUTE.slice(0, 4), mH = Number(HEUTE.slice(5, 7)), soll = planMonatSicht();
    let h = '<div class="fc-card"><div class="fc-ch">Einnahmen Soll / Ist ' + j + ' (Miete & wiederkehrende Einnahmen)</div>';
    if (!IST) return h + '<div class="fc-leer">Ist-Zahlen aus den Kontoumsätzen werden geladen …</div></div>';
    const I = IST.filter(x => SICHT.art === 'gesamt' || (SICHT.art === 'ges' ? x.ges === SICHT.wert : x.obj === SICHT.wert));
    const istM = mk => I.filter(x => x.m === mk && x.b > 0).reduce((a, x) => a + x.b, 0);
    let sJ = 0, iJ = 0; for (let m = 1; m <= mH; m++) { sJ += soll; iJ += istM(j + '-' + String(m).padStart(2, '0')); }
    const istNow = istM(j + '-' + String(mH).padStart(2, '0'));
    h += '<div class="fc-kpis">'
      + kpi('Soll lfd. Jahr (bis ' + MON[mH - 1] + ')', eur(sJ), 'wiederkehrende Einnahmen (fix), netto')
      + kpi('Ist lfd. Jahr', eur(iJ), 'Kontoeingänge ' + j, vz(iJ))
      + kpi('Abweichung lfd. Jahr', eur(iJ - sJ), pz(sJ ? (iJ - sJ) / sJ : null), vz(iJ - sJ), true)
      + kpi('Akt. Monat Soll / Ist', eur(soll) + ' / ' + eur(istNow), 'Abweichung ' + eur(istNow - soll) + ' (' + pz(soll ? (istNow - soll) / soll : null) + ')', vz(istNow - soll)) + '</div>';
    h += '<div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Monat</th><th class="n">Soll</th><th class="n">Ist</th><th class="n">Abw. €</th><th class="n">Abw. %</th></tr></thead><tbody>';
    for (let m = 1; m <= 12; m++) { const mk = j + '-' + String(m).padStart(2, '0'); const past = m <= mH; const i = past ? istM(mk) : null; const a = past ? i - soll : null;
      h += '<tr><td>' + MON[m - 1] + '</td><td class="n">' + eur(soll) + '</td><td class="n">' + (past ? eur(i) : '') + '</td><td class="n ' + (past ? vz(a) : '') + '">' + (past ? eur(a) : '') + '</td><td class="n ' + (past ? vz(a) : '') + '">' + (past ? pz(soll ? a / soll : null) : '') + '</td></tr>'; }
    h += '<tr class="fc-sum"><td>Bis ' + MON[mH - 1] + '</td><td class="n">' + eur(sJ) + '</td><td class="n">' + eur(iJ) + '</td><td class="n ' + vz(iJ - sJ) + '">' + eur(iJ - sJ) + '</td><td class="n ' + vz(iJ - sJ) + '">' + pz(sJ ? (iJ - sJ) / sJ : null) + '</td></tr>';
    return h + '</tbody></table></div><div class="fc-sub">Soll = heutige wiederkehrende Fix-Einnahmen je Monat (netto). Ist = Kontoeingänge laut Buchungen, ohne Umbuchungen zwischen eigenen Konten. Laufender Monat unvollständig.</div></div>';
  }
  const eurc = v => (Math.round(Number(v) || 0)).toLocaleString('de-DE');
  function istEinAus() {
    const j = HEUTE.slice(0, 4), mH = Number(HEUTE.slice(5, 7));
    const mlbl = ISTMETRIC === 'ein' ? 'Einnahmen' : ISTMETRIC === 'aus' ? 'Ausgaben' : 'Saldo';
    const seg = m => '<button onclick="window.FC.setIstMetric(\'' + m + '\')" class="fc-segbtn' + (ISTMETRIC === m ? ' on' : '') + '">' + (m === 'ein' ? 'Einnahmen' : m === 'aus' ? 'Ausgaben' : 'Saldo') + '</button>';
    let h = '<div class="fc-card"><div class="fc-ch">Ist je Immobilie & Gesellschaft – monatlich ' + j
      + '<span class="fc-seg">' + seg('ein') + seg('aus') + seg('saldo') + '</span></div>';
    if (!IST) return h + '<div class="fc-leer">Ist-Zahlen aus den Kontoumsätzen werden geladen …</div></div>';
    const I = IST.filter(x => SICHT.art === 'gesamt' || (SICHT.art === 'ges' ? x.ges === SICHT.wert : x.obj === SICHT.wert));
    if (!I.length) return h + '<div class="fc-leer">Keine Kontoumsätze für diese Sicht.</div></div>';
    const months = []; for (let m = 1; m <= mH; m++) months.push(j + '-' + String(m).padStart(2, '0'));
    const val = b => ISTMETRIC === 'ein' ? (b > 0 ? b : 0) : ISTMETRIC === 'aus' ? (b < 0 ? b : 0) : b;
    function matrix(titel, head, dim, labelFn) {
      const M = {};
      I.forEach(x => { const k = dim === 'ges' ? (x.ges || '(ohne)') : x.obj; if (dim === 'obj' && !k) return; (M[k] = M[k] || {}); M[k][x.m] = (M[k][x.m] || 0) + val(x.b); });
      const keys = Object.keys(M); if (!keys.length) return '';
      const tot = k => months.reduce((a, mk) => a + (M[k][mk] || 0), 0);
      keys.sort((a, b) => Math.abs(tot(b)) - Math.abs(tot(a)));
      let s = '<div class="fc-ch" style="font-size:13px;margin-top:8px">' + titel + ' · ' + mlbl + '</div><div class="fc-scroll"><table class="fc-tab"><thead><tr><th>' + head + '</th>'
        + months.map(mk => '<th class="n">' + MON[Number(mk.slice(5)) - 1].slice(0, 3) + '</th>').join('') + '<th class="n">Jahr</th></tr></thead><tbody>';
      const colSum = {}; let jahrSum = 0;
      keys.forEach(k => { const t = tot(k); jahrSum += t;
        s += '<tr><td>' + esc(labelFn(k)) + '</td>' + months.map(mk => { const v = M[k][mk] || 0; colSum[mk] = (colSum[mk] || 0) + v; return '<td class="n ' + vz(v) + '">' + (v ? eurc(v) : '·') + '</td>'; }).join('') + '<td class="n ' + vz(t) + '"><b>' + eurc(t) + '</b></td></tr>'; });
      s += '<tr class="fc-sum"><td>Gesamt</td>' + months.map(mk => '<td class="n ' + vz(colSum[mk] || 0) + '">' + eurc(colSum[mk] || 0) + '</td>').join('') + '<td class="n ' + vz(jahrSum) + '">' + eurc(jahrSum) + '</td></tr>';
      return s + '</tbody></table></div>';
    }
    h += matrix('Je Gesellschaft', 'Gesellschaft', 'ges', k => k === '(ohne)' ? '(ohne Zuordnung)' : gesText(k));
    h += matrix('Je Immobilie', 'Immobilie', 'obj', k => objText(k));
    return h + '<div class="fc-sub">Werte in €. Kontoumsätze je Monat, Umbuchungen zwischen eigenen Konten ausgenommen; „·" = kein Umsatz. Ausgaben negativ. Immobilien-Zuordnung über das jeweilige Objektkonto; firmenweite Konten erscheinen nur unter „Je Gesellschaft".</div></div>';
  }

  function planCashflowMonat() {
    const j = HEUTE.slice(0, 4);
    const L = { ergebnis: 'Cashflow-Ergebnis', miete: 'Miete (kalt)', betrieb: 'Betriebskosten', bank: 'Bankrate (Zins+Tilgung)' };
    const seg = m => '<button onclick="window.FC.setPlanMetric(\'' + m + '\')" class="fc-segbtn' + (PLANMETRIC === m ? ' on' : '') + '">' + (m === 'ergebnis' ? 'Ergebnis' : m === 'miete' ? 'Miete' : m === 'betrieb' ? 'Betriebsk.' : 'Bankrate') + '</button>';
    let h = '<div class="fc-card"><div class="fc-ch">Plan-Cashflow je Immobilie – monatlich (' + L[PLANMETRIC] + ')'
      + '<span class="fc-seg">' + seg('ergebnis') + seg('miete') + seg('betrieb') + seg('bank') + '</span></div>';
    if (!PLANOBJ.length) return h + '<div class="fc-leer">Keine Portfolio-Daten – ggf. im OS anmelden.</div></div>';
    const P = PLANOBJ.filter(o => SICHT.art === 'gesamt' || (SICHT.art === 'ges' ? o.ges === SICHT.wert : nrm(o.kennung) === nrm(SICHT.wert)));
    if (!P.length) return h + '<div class="fc-leer">Keine Immobilien für diese Sicht.</div></div>';
    const pval = o => PLANMETRIC === 'miete' ? o.miete : PLANMETRIC === 'betrieb' ? -o.betrieb : PLANMETRIC === 'bank' ? -o.bank : o.ergebnis;
    P.sort((a, b) => (a.ges || '').localeCompare(b.ges || '', 'de') || a.kennung.localeCompare(b.kennung, 'de', { numeric: true }));
    h += '<div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Immobilie</th>'
      + MON.map(m => '<th class="n">' + m.slice(0, 3) + '</th>').join('') + '<th class="n">Jahr</th></tr></thead><tbody>';
    const colSum = new Array(12).fill(0); let jahrSum = 0;
    P.forEach(o => { const pa = pval(o), mo = pa / 12; jahrSum += pa;
      h += '<tr><td>' + esc(o.kennung) + ' <span style="color:var(--text-muted);font-size:11px">' + esc(o.ges || '') + '</span></td>'
        + MON.map((m, i) => { colSum[i] += mo; return '<td class="n ' + vz(mo) + '">' + eurc(mo) + '</td>'; }).join('')
        + '<td class="n ' + vz(pa) + '"><b>' + eurc(pa) + '</b></td></tr>'; });
    h += '<tr class="fc-sum"><td>Gesamt</td>' + colSum.map(v => '<td class="n ' + vz(v) + '">' + eurc(v) + '</td>').join('') + '<td class="n ' + vz(jahrSum) + '">' + eurc(jahrSum) + '</td></tr>';
    return h + '</tbody></table></div><div class="fc-sub">Werte in € pro Monat (p.a. ÷ 12, daher über die Monate konstant – Planbasis). Miete = Kaltmiete p.a. (Portfolio); Betriebskosten = aktive wiederkehrende Zahlungen je Objekt (ohne Darlehen); Bankrate = Kapitaldienst p.a. (Zins + Tilgung); Ergebnis = Miete − Betriebskosten − Bankrate. Gleiche Logik wie die Cashflow-Übersicht.</div></div>';
  }

  /* ---------- Render ---------- */
  function render(el, opts) {
    opts = opts || {};
    LASTEL = el; LASTOPTS = opts;
    if (opts.sicht) SICHT = opts.sicht;
    if (opts.sz) SZ = opts.sz;
    if (!GELADEN) { el.innerHTML = '<div class="fc-leer">Wird geladen …</div>'; return; }
    const R = rechnen();
    const frei = R.start - R.steuern - R.rueckz;
    let h = '';
    h += '<div class="fc-sub" style="margin-bottom:8px">Sicht: <b>' + esc(sichtLabel()) + '</b> · Szenario: <b>' + esc(szLabel()) + '</b> · Quelle: Finanz-Cockpit (Zahlungsströme, Kontostände, Finanzierungen)</div>';

    h += '<div class="fc-bereich">Liquidität & Vorschau</div><div class="fc-kpis">'
      + kpi('Tiefster Kontostand 12 Monate', eur(R.min12.w), 'am ' + dmy(R.min12.d), vz(R.min12.w), true)
      + kpi('Tiefster Kontostand 13 Wochen', eur(R.min13.w), 'am ' + dmy(R.min13.d), vz(R.min13.w), true)
      + kpi('Kontostand heute', eur(R.start), R.K.length + ' Konten', vz(R.start))
      + kpi('Reichweite', R.abfluss > 0 ? (R.start / R.abfluss).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' Monate' : '–', 'Kontostand ÷ monatl. Fixkosten inkl. Kapitaldienst (' + eur(R.abfluss) + ')')
      + kpi('Freie Liquidität', eur(frei), 'nach Rücklagen Steuern (' + eur(R.steuern) + ') + fällige Darlehen (' + eur(R.rueckz) + ')', vz(frei)) + '</div>';

    h += '<div class="fc-bereich">Ergebnis & Rentabilität</div><div class="fc-kpis">'
      + kpi('Umsatz netto 12 Monate (Plan)', eur(R.umsatz), 'Monat: ' + eur(R.umsatz / 12) + (R.ausfall ? ' · nach Mietausfall' : ''))
      + kpi('Monatliche Fixkosten', eur(R.fixkosten), 'Grundlast, inkl. Zinsen, ohne Tilgung')
      + kpi('Ergebnis vor Steuern 12 Monate', eur(R.ergebnis), 'Umsatzrendite ' + pz(R.umsatz ? R.ergebnis / R.umsatz : null), vz(R.ergebnis), true)
      + kpi('Mietausfall 12 Monate (erwartet)', eur(R.ausfall), 'Quote laut Vorjahr: ' + pz(MAG), R.ausfall ? 'neg' : '') + '</div>';

    h += '<div class="fc-bereich">Projekte, Ankauf & Finanzierung</div><div class="fc-kpis">'
      + kpi('Zinsen 12 Monate', eur(R.finZins), 'aus allen Finanzierungen')
      + kpi('Tilgung & Rückzahlungen 12 Monate', eur(R.finTilg), 'davon endfällig: ' + eur(R.rueckz))
      + kpi('Gesicherter Umsatz 12 Monate', eur(R.gesichert), 'vertraglich fix, noch nicht bezahlt (brutto)')
      + kpi('Gewichtete Pipeline', eur(R.pipe), 'Pipeline-Einnahmen × Wahrscheinlichkeit') + '</div>';

    /* 12-Monats-Vorschau */
    h += '<div class="fc-card"><div class="fc-ch">Vorschau 12 Monate</div><div class="fc-scroll"><table class="fc-tab"><thead><tr><th>Monat</th><th class="n">Einnahmen</th><th class="n">Ausgaben</th><th class="n">Ergebnis</th><th class="n">Kontostand</th></tr></thead><tbody>';
    for (const m of R.M) { const tief = R.min12.d.slice(0, 7) === m.m; h += '<tr' + (tief ? ' class="fc-tief"' : '') + '><td>' + MON[Number(m.m.slice(5)) - 1] + ' ' + m.m.slice(0, 4) + '</td><td class="n pos">' + eur(m.ein) + '</td><td class="n neg">' + eur(m.aus) + '</td><td class="n ' + vz(m.erg) + '">' + eur(m.erg) + '</td><td class="n ' + vz(m.saldo) + '"><b>' + eur(m.saldo) + '</b></td></tr>'; }
    h += '</tbody></table></div><div class="fc-sub">Markiert: Monat mit dem tiefsten Kontostand. Mieteinnahmen nach erwartetem Mietausfall; Ergebnis netto ohne Tilgung und Steuern.</div></div>';

    /* Soll/Ist Einnahmen + Ist je Immobilie/Gesellschaft + Projekte + Darlehen */
    h += sollIstEinnahmen();
    h += istEinAus();
    h += planCashflowMonat();
    h += projekte();
    h += darlehen(R);
    el.innerHTML = h;
  }

  function setIstMetric(m) { ISTMETRIC = (m === 'ein' || m === 'aus') ? m : 'saldo'; if (LASTEL) render(LASTEL, LASTOPTS); }
  function setPlanMetric(m) { PLANMETRIC = ['miete', 'betrieb', 'bank'].includes(m) ? m : 'ergebnis'; if (LASTEL) render(LASTEL, LASTOPTS); }
  window.FC = { load, render, setIstMetric, setPlanMetric, get GES() { return GES; }, get geladen() { return GELADEN; } };
})();
