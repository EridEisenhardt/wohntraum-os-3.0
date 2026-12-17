/* Mietangebote: füllt die Original-Vorlagen der Ämter (PDF) mit den Daten aus der Mietkalkulation.
   Die Vorlagen selbst bleiben unverändert: Formularfelder werden nur befüllt, bei Vorlagen ohne Felder
   wird der Text an die vorgesehenen Stellen geschrieben. Benötigt pdf-lib (window.PDFLib oder require). */
(function (wurzel) {
  const lib = () => (typeof PDFLib !== 'undefined' ? PDFLib : wurzel.PDFLib || (typeof require === 'function' ? require('pdf-lib') : null))

  // Vorlagen: Datei liegt im Speicher (Bucket „vertraege“), hochladen über die Seite Vertragsvorlagen
  const VORLAGEN = [
    { id: 'jc_alzey_worms', name: 'Alzey-Worms Jobcenter_R6S16S58', kurz: 'Alzey-Worms Jobcenter_R6S16S58', gebiet: /^Alzey-Worms|^Stadt Worms/ },
    { id: 'kreis_bad_kreuznach', name: 'Bad Kreuznach', kurz: 'Bad Kreuznach', gebiet: /Kreuznach/ },
    { id: 'kreis_mainz_bingen', name: 'Mainz-Bingen', kurz: 'Mainz-Bingen', gebiet: /^Mainz-Bingen/ },
    { id: 'sozialamt_alzey_worms', name: 'Alzey-Worms Sozialamt_R6-S16S58', kurz: 'Alzey-Worms Sozialamt_R6-S16S58', gebiet: null },
    { id: 'mietbescheinigung_asyl', name: 'Mietbescheinigung Asyl', kurz: 'Mietbescheinigung Asyl', gebiet: null }
  ].map(v => Object.assign(v, { datei: 'mietangebot-vorlagen/' + v.id + '.pdf' }))

  // Zusätzliche Angaben, die nicht in der Kalkulation stehen (je nach gewählter Vorlage)
  const FRAGEN = [
    { key: 'ort_datum', label: 'Ort, Datum', vorlagen: ['jc_alzey_worms', 'kreis_bad_kreuznach', 'kreis_mainz_bingen', 'sozialamt_alzey_worms', 'mietbescheinigung_asyl'] },
    { key: 'bg_nummer', label: 'BG-Nummer / Aktenzeichen', vorlagen: ['jc_alzey_worms', 'kreis_bad_kreuznach', 'kreis_mainz_bingen', 'sozialamt_alzey_worms'] },
    { key: 'baujahr', label: 'Baujahr / Jahr der Bezugsfertigkeit', vorlagen: ['jc_alzey_worms', 'kreis_bad_kreuznach', 'kreis_mainz_bingen', 'mietbescheinigung_asyl'] },
    { key: 'zimmer', label: 'Anzahl Zimmer', vorlagen: ['jc_alzey_worms', 'kreis_mainz_bingen', 'mietbescheinigung_asyl'] },
    { key: 'kuechen', label: 'Anzahl Küchen', vorgabe: '1', vorlagen: ['jc_alzey_worms'] },
    { key: 'baeder', label: 'Anzahl Bäder', vorgabe: '1', vorlagen: ['jc_alzey_worms'] },
    { key: 'heizungsart', label: 'Heizungsart', vorgabe: 'Gas', liste: ['Gas', 'Öl', 'Fernwärme', 'Strom', 'Wärmepumpe', 'Holz / Pellets', 'Kohle'], vorlagen: ['jc_alzey_worms', 'kreis_bad_kreuznach', 'kreis_mainz_bingen', 'mietbescheinigung_asyl'] },
    { key: 'warmwasser', label: 'Warmwasser', vorgabe: 'zentral über die Heizung', liste: ['zentral über die Heizung', 'dezentral (Boiler / Durchlauferhitzer)'], vorlagen: ['jc_alzey_worms', 'kreis_bad_kreuznach', 'kreis_mainz_bingen', 'sozialamt_alzey_worms'] },
    { key: 'kochfeuerung', label: 'Kochfeuerung', vorgabe: 'Strom', liste: ['Strom', 'Gas'], vorlagen: ['kreis_bad_kreuznach'] },
    { key: 'geschoss', label: 'Geschoss', liste: ['EG', 'OG', 'DG'], vorlagen: ['kreis_mainz_bingen', 'mietbescheinigung_asyl'] },
    { key: 'etage', label: 'Etage (Zahl, z. B. 1 für 1. OG)', vorlagen: ['mietbescheinigung_asyl'] },
    { key: 'seite', label: 'Lage im Geschoss', liste: ['links', 'Mitte', 'rechts'], vorlagen: ['mietbescheinigung_asyl'] },
    { key: 'mitbewohner', label: 'Namen der weiteren Haushaltsangehörigen', vorlagen: ['mietbescheinigung_asyl'] },
    { key: 'ww_art', label: 'Warmwasserbereitung über', liste: ['Heizung', 'Boiler / Untertischgerät (Strom)', 'Boiler / Untertischgerät (Gas)', 'Durchlauferhitzer (Strom)', 'Durchlauferhitzer (Gas)'], vorlagen: ['mietbescheinigung_asyl'] },
    { key: 'ausstattung', label: 'Die Wohnung ist', liste: ['leer', 'nur Einbauküche', 'teilmöbliert', 'vollmöbliert'], vorlagen: ['mietbescheinigung_asyl'] },
    { key: 'regelmaessig', label: 'Miete wird regelmäßig gezahlt', vorgabe: 'ja', liste: ['ja', 'nein'], vorlagen: ['mietbescheinigung_asyl'] },
    { key: 'rueckstand', label: 'Mietrückstand in Euro (leer = keiner)', vorlagen: ['mietbescheinigung_asyl'] },
    { key: 'einbaukueche', label: 'Einbauküche vorhanden', liste: ['ja', 'nein'], vorlagen: ['kreis_mainz_bingen'] },
    { key: 'moebliert', label: 'Möbliert', liste: ['ja', 'nein'], vorlagen: ['kreis_mainz_bingen'] },
    { key: 'garage_pflicht', label: 'Anmietung Garage / Stellplatz verpflichtend', vorgabe: 'nein', liste: ['ja', 'nein'], vorlagen: ['kreis_bad_kreuznach'] },
    { key: 'renovierung', label: 'Wohnung renovierungsbedürftig', vorgabe: 'nein', liste: ['ja', 'nein'], vorlagen: ['sozialamt_alzey_worms'] },
    { key: 'kaution_darlehen', label: 'Darlehen für die Mietkaution beantragen', vorgabe: 'ja', liste: ['ja', 'nein'], vorlagen: ['jc_alzey_worms'] }
  ]
  const VERMIETER = { name: 'Eric Eisenhardt', anschrift: 'Dalheimer Straße 70, 55278 Dexheim', ort: 'Dexheim', telefon: '06133-9382937' }

  const zahl = v => { if (typeof v === 'number') return v; const s = String(v == null ? '' : v).trim().replace(/\s|€/g, ''); return Number(/,/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s) || 0 }
  const eur = n => { n = zahl(n); if (!n) return ''; const [g, k] = Math.abs(n).toFixed(2).split('.'); return (n < 0 ? '-' : '') + g.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + k }
  const ja = v => /^(ja|true|1|zentral)/i.test(String(v || ''))
  const p2 = n => String(n).padStart(2, '0')
  const heute = () => { const d = new Date(); return p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '.' + d.getFullYear() }

  // Vorschlag nach Gebiet der Kalkulation
  function vorschlag(gebiet) { const g = String(gebiet || ''); return VORLAGEN.filter(v => v.gebiet && v.gebiet.test(g)).map(v => v.id) }
  function fragenFuer(ids) { return FRAGEN.filter(f => f.vorlagen.some(id => ids.includes(id))) }

  // Daten zusammenstellen. D = { vorname, nachname, anschrift (bisher), personen, mietbeginn (TT.MM.JJJJ), wohnung (Anschrift mit WE), lage,
  //   wfl, kalt, bk, hk, strom, wlan, garage, moebel, ebk, gesamt, kaution, objekt_kz, einheit }, A = Antworten der Fragen
  function aufbereiten(D, A) {
    const a = Object.assign({}, A || {})
    if (!a.baujahr && D.baujahr) a.baujahr = String(D.baujahr)
    if (!a.heizungsart && D.heizungsart) a.heizungsart = String(D.heizungsart)
    if (!a.ort_datum) a.ort_datum = VERMIETER.ort + ', ' + heute()
    FRAGEN.forEach(f => { if ((a[f.key] == null || a[f.key] === '') && f.vorgabe) a[f.key] = f.vorgabe })
    if (!a.zimmer && D.zimmer) a.zimmer = String(D.zimmer)
    if (!a.einbaukueche) a.einbaukueche = zahl(D.ebk) ? 'ja' : 'nein'
    if (!a.moebliert) a.moebliert = zahl(D.moebel) ? 'ja' : 'nein'
    if (!a.geschoss) { const l = String(D.lage || '').toUpperCase(); a.geschoss = /DG|DACH/.test(l) ? 'DG' : /EG|ERDG|PARTERRE/.test(l) ? 'EG' : /OG/.test(l) ? 'OG' : '' }
    if (!a.etage) { const m = String(D.lage || '').match(/(\d+)\s*\.?\s*(OG|Obergeschoss|Stock|Etage)/i); a.etage = m ? m[1] : '' }
    if (!a.seite) { const l = String(D.lage || '').toLowerCase(); a.seite = /links/.test(l) ? 'links' : /rechts/.test(l) ? 'rechts' : /mitte/.test(l) ? 'Mitte' : '' }
    if (!a.ww_art) a.ww_art = /^dezentral/i.test(a.warmwasser || '') ? 'Durchlauferhitzer (Strom)' : 'Heizung'
    if (!a.ausstattung) a.ausstattung = zahl(D.moebel) ? 'teilmöbliert' : zahl(D.ebk) ? 'nur Einbauküche' : 'leer'
    const adr = String(D.anschrift || '').trim(), i = adr.lastIndexOf(',')
    return Object.assign({}, D, a, {
      name_nv: [String(D.nachname || '').toUpperCase(), D.vorname].filter(Boolean).join(' '),
      name_kv: [D.nachname, D.vorname].filter(Boolean).join(', '),
      name_vn: [D.vorname, D.nachname].filter(Boolean).join(' '),
      adr1: i > 0 ? adr.slice(0, i).trim() : adr, adr2: i > 0 ? adr.slice(i + 1).trim() : '',
      ww_zentral: /^zentral/i.test(a.warmwasser || ''), heute: heute()
    })
  }

  // ---------- Werkzeuge ----------
  function formular(doc) {
    const f = doc.getForm()
    const feld = n => { try { return f.getField(n) } catch (e) { return null } }
    return {
      text(n, w) { const x = feld(n); if (x && x.setText) x.setText(String(w == null ? '' : w)) },
      // nur befüllen, wenn die Vorlage dort nichts stehen hat
      leer(n, w) { const x = feld(n); if (x && x.setText && !String(x.getText() || '').trim()) x.setText(String(w == null ? '' : w)) },
      kreuz(n, an) { const x = feld(n); if (x && x.check) an ? x.check() : x.uncheck() },
      fertig(font) { try { f.updateFieldAppearances(font) } catch (e) {} }
    }
  }
  function zeichner(doc, font) {
    const P = doc.getPages(), { rgb } = lib(), farbe = rgb(0.05, 0.1, 0.35)
    return {
      // x, y: Grundlinie von oben gemessen (Punkt)
      // rechts = true: x ist der rechte Rand (für Beträge vor dem €-Zeichen)
      text(s, x, y, w, groesse, b, rechts) {
        w = String(w == null ? '' : w); if (!w) return; const p = P[s - 1], h = p.getHeight(); let g = groesse || 10
        if (b) while (g > 6 && font.widthOfTextAtSize(w, g) > b) g -= 0.5
        p.drawText(w, { x: rechts ? x - font.widthOfTextAtSize(w, g) : x, y: h - y, size: g, font, color: farbe })
      },
      // Kreuz in ein Kästchen, x/y = linke obere Ecke, k = Kantenlänge
      kreuz(s, x, y, an, k) { if (!an) return; k = k || 7; const p = P[s - 1], h = p.getHeight(), o = 1.2
        p.drawLine({ start: { x: x + o, y: h - y - o }, end: { x: x + k - o, y: h - y - k + o }, thickness: 1.1, color: farbe })
        p.drawLine({ start: { x: x + o, y: h - y - k + o }, end: { x: x + k - o, y: h - y - o }, thickness: 1.1, color: farbe }) },
      async bild(s, x, y, b, daten) { if (!daten) return; const p = P[s - 1], h = p.getHeight(); let im
        try { im = daten[0] === 0x89 ? await doc.embedPng(daten) : daten[0] === 0xff ? await doc.embedJpg(daten) : null } catch (e) { im = null }
        if (!im) return; const f = b / im.width
        p.drawImage(im, { x, y: h - y - im.height * f, width: b, height: im.height * f }) }
    }
  }

  // ---------- Befüllen je Vorlage ----------
  const FUELLEN = {
    async jc_alzey_worms(doc, V, Z) {
      const F = formular(doc), anschrift = V.wohnung, bg = String(V.bg_nummer || '').replace(/^\s*52704\s*\/\/\s*00\s*/, '')
      // Eigenanteil Strom / WLAN in die Lücken der Notiz auf Seite 4
      Z.text(4, 355.5, 288, zahl(V.strom) ? eur(V.strom) : '', 7, 30, true); Z.text(4, 436.5, 288, zahl(V.wlan) ? eur(V.wlan) : '', 7, 30, true)
      // Seite 1: Antrag auf Zusicherung
      F.text('BG-Nummer', bg); F.text('Name_Antragsteller', V.name_vn); F.text('Adresse 1', V.adr1); F.text('Adresse 2', V.adr2)
      F.text('Betrag', V.anschrift_ort || V.adr2); F.text('Betrag_2', anschrift)
      F.kreuz('Markierfeld 1', true); F.kreuz('Markierfeld 1_4', ja(V.kaution_darlehen)); F.kreuz('Markierfeld 1_2', false); F.kreuz('Markierfeld 1_3', false)
      // Seite 3: Darlehen Mietkaution
      const dl = ja(V.kaution_darlehen)
      F.text('BG-Nummer_2', dl ? bg : ''); F.text('Name_Antragsteller_2', dl ? V.name_vn : ''); F.text('Adresse 1_2', dl ? V.adr1 : ''); F.text('Adresse 2_2', dl ? V.adr2 : '')
      F.text('Textfeld 3_2', dl ? anschrift : ''); F.text('Textfeld 4', dl ? eur(V.kaution) : '')
      F.text('Textfeld 5_5', dl ? [V.objekt_kz, V.einheit, 'Kaution', V.nachname].filter(Boolean).join(' ') : ''); F.text('Textfeld 4_2', V.ort_datum)
      // Seite 4: Wohnungsangebot
      F.text('Datum Antragstellung', V.name_nv); F.text('Textfeld 2', V.personen); F.text('Textfeld 3_3', V.mietbeginn); F.text('Textfeld 6', anschrift)
      F.text('Datum Antragstellung_7', String(V.wfl || '').replace('.', ','))
      F.text('Datum Antragstellung_8', eur(V.kalt)); F.text('Datum Antragstellung_9', eur(V.hk)); F.text('Datum Antragstellung_10', eur(V.bk))
      F.kreuz('Markierfeld 1_5', false); F.kreuz('Markierfeld 1_6', true); F.text('Datum Antragstellung_11', '')
      F.text('Datum Antragstellung_12', eur(V.garage))
      F.text('Datum Antragstellung_2', V.zimmer); F.text('Datum Antragstellung_3', V.kuechen); F.text('Datum Antragstellung_4', V.baeder)
      F.text('Datum Antragstellung_5', V.baujahr); F.text('Datum Antragstellung_6', V.heizungsart)
      F.kreuz('Markierfeld 3', V.ww_zentral); F.kreuz('Markierfeld 3_2', !V.ww_zentral)
      return F
    },
    async kreis_mainz_bingen(doc, V) {
      const F = formular(doc), sonst = [zahl(V.strom) ? 'Strom ' + eur(V.strom) : '', zahl(V.wlan) ? 'WLAN ' + eur(V.wlan) : ''].filter(Boolean).join(' / ')
      F.text('Name Vorname Mietinteressent', V.name_kv); F.text('AzLSB Aktenzeichen', V.bg_nummer)
      F.text('aktueller Wohnort Straße Hausnummer Postleitzahl und Ort', V.anschrift)
      F.text('Anschrift der neuen Unterkunft Straße Hausnummer Postleitzahl und Ort', V.wohnung)
      F.text('Gesamtanzahl der Bewohner', V.personen); F.text('Bezug der neu angemieteten Wohnung am', V.mietbeginn)
      F.text('Euro', eur(V.kalt)); F.text('Euro_2', eur(V.bk)); F.text('Euro_3', eur(V.hk)); F.text('Euro_4', '')
      const h = String(V.heizungsart || '').toLowerCase()
      F.kreuz('Heizöl', /öl/.test(h)); F.kreuz('Erdgas', /gas/.test(h)); F.kreuz('Fernwärme', /fernw/.test(h)); F.kreuz('sonstiges', !!h && !/öl|gas|fernw/.test(h))
      F.kreuz('ja', !V.ww_zentral); F.kreuz('nein', V.ww_zentral)
      F.kreuz('ja_2', !!zahl(V.garage)); F.kreuz('nein_2', !zahl(V.garage)); F.text('Euro_5', eur(V.garage))
      const mb = zahl(V.moebel) + zahl(V.ebk)
      F.kreuz('ja_3', !!mb); F.kreuz('nein_3', !mb); F.text('Euro_6', eur(mb))
      F.text('Sonstige Kosten zB in Miete enthaltene Abschläge für Stromkosten', sonst); F.text('Euro_7', eur(zahl(V.strom) + zahl(V.wlan)))
      F.text('Euro_8', eur(V.gesamt)); F.kreuz('ja_4', false); F.kreuz('nein_4', true)
      F.text('Text1', V.baujahr); F.text('Die Wohnung wurde vom Antragsteller bezogen am', V.mietbeginn)
      F.text('Größe der Wohnung m²', String(V.wfl || '').replace('.', ',')); F.text('Anzahl der Zimmer', V.zimmer)
      F.kreuz('ja_5', ja(V.einbaukueche)); F.kreuz('nein_5', !ja(V.einbaukueche))
      F.kreuz('EG', V.geschoss === 'EG'); F.kreuz('OG', V.geschoss === 'OG'); F.kreuz('DG', V.geschoss === 'DG')
      F.kreuz('vollteilmöbliert', ja(V.moebliert)); F.text('Ort DatumRow1', V.ort_datum)
      F.leer('Name Vorname Vermieter', VERMIETER.name); F.leer('Anschrift Vermieter Straße Hausnummer PLZ Wohnort', VERMIETER.anschrift)
      return F
    },
    async kreis_bad_kreuznach(doc, V, Z) {
      Z.text(1, 82, 122, [V.name_vn, V.anschrift, V.bg_nummer ? 'BG ' + V.bg_nummer : ''].filter(Boolean).join(', '), 10, 420)
      Z.text(1, 82, 155, [V.wohnung, V.lage].filter(Boolean).join(', '), 10, 420)
      Z.text(1, 82, 183, [VERMIETER.name, VERMIETER.anschrift, 'Tel. ' + VERMIETER.telefon].join(', '), 10, 420)
      Z.text(1, 352, 266, V.personen, 10, 34)
      Z.text(1, 529, 290, eur(V.kalt), 10, 44, true)
      const g = zahl(V.garage), hk = !!zahl(V.hk), bk = !!zahl(V.bk)
      Z.text(1, 153, 323, g ? eur(g) : '', 9, 34, true)
      Z.kreuz(1, 336.5, 317, false, 6); Z.kreuz(1, 336.5, 329, !!g, 6)
      Z.kreuz(1, 347, 352.5, g && ja(V.garage_pflicht), 6); Z.kreuz(1, 347, 364.3, g && !ja(V.garage_pflicht), 6)
      // Eigenanteil Strom / WLAN (zahlt der Mieter selbst, nicht in den Gesamtkosten)
      Z.text(1, 525, 360, zahl(V.strom) ? eur(V.strom) : "", 10, 40, true); Z.text(1, 525, 377, zahl(V.wlan) ? eur(V.wlan) : "", 10, 40, true)
      Z.text(1, 527, 395, eur(V.hk), 10, 44, true)
      Z.text(1, 349, 429, V.heizungsart, 10, 50)
      Z.kreuz(1, 347, 445.8, hk, 6); Z.kreuz(1, 417, 445.8, hk, 6); Z.kreuz(1, 347, 457.6, !hk, 6)
      Z.kreuz(1, 347, 481.2, V.ww_zentral, 6); Z.kreuz(1, 347, 493, !V.ww_zentral, 6)
      Z.text(1, 349, 523, V.kochfeuerung, 10, 50)
      Z.text(1, 524, 560, eur(V.bk), 10, 42, true)
      Z.kreuz(1, 347, 575.5, bk, 6); Z.kreuz(1, 417, 575.5, bk, 6); Z.kreuz(1, 347, 599, !bk, 6)
      Z.text(1, 527, 619, eur(zahl(V.kalt) + zahl(V.hk) + zahl(V.bk)), 10, 44, true)
      Z.text(1, 349, 667, V.baujahr, 10, 50); Z.text(1, 349, 690, V.mietbeginn, 10, 50); Z.text(1, 349, 714, String(V.wfl || '').replace('.', ','), 10, 50)
      Z.text(1, 54, 759, V.ort_datum, 9, 220)
    },
    async mietbescheinigung_asyl(doc, V, Z, B) {
      const k = 10.5, nk = zahl(V.bk) + zahl(V.strom) + zahl(V.wlan) + zahl(V.moebel) + zahl(V.ebk), kalt = zahl(V.kalt) + zahl(V.garage)
      const pers = Number(V.personen) || 0
      Z.text(1, 175, 66, V.name_vn, 10, 142); Z.text(1, 375, 66, pers > 1 ? String(pers - 1) : pers === 1 ? '0' : '', 10, 46)
      Z.text(1, 198, 91, V.wohnung, 10, 350)
      Z.text(1, 92, 154, V.mietbeginn, 10, 84); Z.text(1, 72, 167, V.mitbewohner, 10, 475)
      // Lage der Wohnung
      Z.text(1, 143, 217, V.geschoss === 'OG' ? V.etage : '', 9, 10)
      const zeile = { EG: 208, OG: 221, DG: 233.5 }[V.geschoss]
      if (zeile) { Z.kreuz(1, 178, zeile, true, k); Z.kreuz(1, { links: 284, mitte: 325, rechts: 367.5 }[String(V.seite || '').toLowerCase()] || 0, zeile, !!V.seite, k) }
      Z.kreuz(1, 532, 208, true, k)
      // Miete
      Z.text(1, 86, 274, V.mietbeginn, 10, 66); Z.text(1, 493, 274, eur(kalt), 10, 70, true); Z.text(1, 494, 287, eur(V.garage), 10, 70, true)
      Z.kreuz(1, 248.5, 315, !!zahl(V.hk), k); Z.text(1, 493, 324.5, eur(V.hk), 10, 60, true)
      const h = String(V.heizungsart || '').toLowerCase(), bek = /öl|gas|fernw|kohle|^strom/.test(h)
      Z.kreuz(1, 248.5, 340.5, /öl/.test(h), k); Z.kreuz(1, 319.5, 340.5, /gas/.test(h), k); Z.kreuz(1, 425.5, 340.5, /^strom/.test(h), k)
      Z.kreuz(1, 248.5, 353, /kohle/.test(h), k); Z.kreuz(1, 319.5, 353, /fernw/.test(h), k)
      if (h && !bek) { Z.kreuz(1, 425.5, 353, true, k); Z.text(1, 440, 362, V.heizungsart, 9, 70) }
      const ww = String(V.ww_art || '')
      Z.kreuz(1, 248.5, 366, /^heizung/i.test(ww), k)
      Z.kreuz(1, 248.5, 378.5, /boiler/i.test(ww), k); Z.kreuz(1, 377, 378.5, /boiler/i.test(ww) && /gas/i.test(ww), 10); Z.kreuz(1, 419, 378.5, /boiler/i.test(ww) && /strom/i.test(ww), 10)
      Z.kreuz(1, 248.5, 391, /durchlauf/i.test(ww), k); Z.kreuz(1, 355, 391, /durchlauf/i.test(ww) && /gas/i.test(ww), k); Z.kreuz(1, 390.5, 391, /durchlauf/i.test(ww) && /strom/i.test(ww), k)
      // Nebenkosten inkl. Möblierung, Strom und WLAN
      Z.kreuz(1, 248.5, 416.5, !!nk, k); Z.text(1, 493, 426, eur(nk), 10, 60, true)
      const aus = String(V.ausstattung || ''), mb = zahl(V.moebel) + zahl(V.ebk), voll = /voll/.test(aus), teil = /teil|einbau/i.test(aus)
      Z.kreuz(1, 142.5, 460, voll, k); Z.kreuz(1, 178, 460, !voll, k); Z.text(1, 491, 470, voll ? eur(mb) : '', 10, 56, true)
      Z.kreuz(1, 142.5, 478.5, teil, k); Z.kreuz(1, 178, 478.5, !teil, k); Z.text(1, 491, 488, teil ? eur(mb) : '', 10, 56, true)
      Z.text(1, 492, 543, eur(V.strom), 10, 56, true)
      Z.text(1, 512, 568.5, eur(kalt + zahl(V.hk) + nk), 10, 80, true)
      // Angaben über die Wohnung
      Z.text(1, 432, 612, V.baujahr, 10, 60); Z.text(1, 180, 631, V.zimmer, 10, 40); Z.text(1, 344, 631, String(V.wfl || '').replace('.', ','), 10, 40, true)
      const zh = !!zahl(V.hk) && /öl|gas|fernw|wärmepumpe|pellet|holz/.test(h)
      Z.kreuz(1, 425.5, 639.5, zh, k); Z.kreuz(1, 461, 639.5, !zh, k)
      Z.kreuz(1, 213.5, 658, true, k)
      Z.kreuz(1, 177, 676.5, aus === 'leer', 10); Z.kreuz(1, 275.5, 676.5, /teil/.test(aus), k); Z.kreuz(1, 387.5, 676.5, voll, 10); Z.kreuz(1, 514.5, 676.5, /einbau/i.test(aus), 10)
      Z.kreuz(1, 250, 695, ja(V.regelmaessig), k); Z.kreuz(1, 286.5, 695, !ja(V.regelmaessig), k)
      Z.text(1, 337, 717, zahl(V.rueckstand) ? eur(V.rueckstand) : '', 9, 18, true)
      Z.kreuz(1, 539, 725.5, true, k)
      Z.text(1, 200, 754, 'Wohn(T)raum Rheinhessen GmbH, ' + VERMIETER.name, 10, 340); Z.text(1, 200, 772, VERMIETER.anschrift, 10, 340); Z.text(1, 200, 791, VERMIETER.telefon, 10, 340)
      Z.text(1, 72, 808, V.ort_datum, 8, 95)
      await Z.bild(1, 172, 792, 75, B.unterschrift_eric)
    },
    async sozialamt_alzey_worms(doc, V, Z, B) {
      Z.text(1, 410, 78, V.bg_nummer, 8, 95)
      Z.text(1, 71, 104, VERMIETER.name + ', ' + VERMIETER.anschrift, 9, 300)
      Z.text(1, 98, 190, V.name_vn, 10, 220)
      Z.text(1, 197, 218, V.personen, 10, 22); Z.text(1, 428, 218, V.mietbeginn, 10, 60)
      Z.text(1, 203, 245, V.wohnung, 10, 330)
      Z.text(1, 144, 273, String(V.wfl || '').replace('.', ','), 10, 30)
      Z.text(1, 169, 300, eur(V.kalt), 10, 28, true)
      Z.text(1, 169, 328, eur(V.bk), 9, 28, true); Z.text(1, 268, 328, eur(V.hk), 9, 28, true); Z.text(1, 349, 328, eur(V.strom), 9, 28, true); Z.text(1, 435, 328, eur(V.wlan), 9, 28, true)
      Z.kreuz(1, 249, 350, V.ww_zentral, 10); Z.kreuz(1, 321, 350, !V.ww_zentral, 10)
      Z.kreuz(1, 249, 377, ja(V.renovierung), 10); Z.kreuz(1, 321, 377, !ja(V.renovierung), 10)
      Z.kreuz(1, 144, 404, !!zahl(V.kaution), 10); Z.text(1, 269, 413, eur(V.kaution), 8, 28, true); Z.kreuz(1, 285, 404, !zahl(V.kaution), 10)
      Z.text(1, 88, 440, V.ort_datum, 10, 100)
      // Unterschrift Eric über „Datum / Unterschrift“ (die anderen Vorlagen enthalten sie bereits)
      await Z.bild(1, 170, 417, 95, B.unterschrift_eric)
    }
  }

  // Manche Vorlagen wurden nachträglich bearbeitet: die Seite zeigt neuere Feld-Objekte als das Formularverzeichnis.
  // Damit genau die sichtbaren Felder befüllt werden, wird das Verzeichnis aus den Feldern der Seiten neu aufgebaut.
  function felderAusSeiten(doc) {
    const L = lib(), { PDFName, PDFDict, PDFArray, PDFRef } = L, ctx = doc.context, refs = [], seen = new Set()
    const ac = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict); if (!ac) return
    for (const p of doc.getPages()) {
      const an = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray); if (!an) continue
      for (let i = 0; i < an.size(); i++) {
        let r = an.get(i); if (!(r instanceof PDFRef)) continue
        let d = ctx.lookup(r, PDFDict); if (!d || String(d.get(PDFName.of('Subtype'))) !== '/Widget') continue
        let n = 0; while (d.get(PDFName.of('Parent')) && n++ < 10) { r = d.get(PDFName.of('Parent')); d = ctx.lookup(r, PDFDict) }
        if (!d.get(PDFName.of('T')) || seen.has(r.toString())) continue
        seen.add(r.toString()); refs.push(r)
      }
    }
    if (refs.length) ac.set(PDFName.of('Fields'), ctx.obj(refs))
  }

  // Eine Vorlage befüllen → Uint8Array (Formular bleibt bearbeitbar)
  // Kommentare (FreeText) in den Vorlagen mit festen Beträgen für Strom oder WLAN, z. B. „40,00€ Strom“:
  // Kommentar entfernen und an derselben Stelle den Betrag aus der Kalkulation eintragen (leer, wenn dort nichts steht)
  function notizenAktualisieren(doc, V, font) {
    const L = lib(), N = L.PDFName.of, farbe = L.rgb(0.05, 0.1, 0.35)
    for (const p of doc.getPages()) {
      const A = p.node.lookup(N('Annots')); if (!A || typeof A.size !== 'function') continue
      for (let i = A.size() - 1; i >= 0; i--) {
        const d = doc.context.lookup(A.get(i)); if (!d || typeof d.get !== 'function') continue
        const typ = d.get(N('Subtype')); if (!typ || String(typ) !== '/FreeText') continue
        const c = d.get(N('Contents')); const txt = c && typeof c.decodeText === 'function' ? c.decodeText() : ''
        const art = /strom/i.test(txt) ? 'strom' : /wlan/i.test(txt) ? 'wlan' : ''
        if (!art || !/\d/.test(txt)) continue
        const r = d.get(N('Rect')); const R = r && typeof r.asArray === 'function' ? r.asArray().map(x => x.asNumber()) : null
        A.remove(i)
        if (!R || !zahl(V[art])) continue
        const w = eur(V[art]) + (art === 'strom' ? ' € Strom' : ' € WLAN'), g = 9
        p.drawText(w, { x: Math.min(R[0], R[2]) + 2, y: (R[1] + R[3]) / 2 - g / 3, size: g, font, color: farbe })
      }
    }
  }

  async function ausfuellen(id, vorlageBytes, D, A, bilder) {
    const L = lib(), V = aufbereiten(D, A), doc = await L.PDFDocument.load(vorlageBytes)
    felderAusSeiten(doc)
    const font = await doc.embedFont(L.StandardFonts.Helvetica)
    notizenAktualisieren(doc, V, font)
    const F = await FUELLEN[id](doc, V, zeichner(doc, font), bilder || {})
    if (F && F.fertig) F.fertig(font)
    return doc.save()
  }

  const api = { VORLAGEN, FRAGEN, VERMIETER, vorschlag, fragenFuer, aufbereiten, ausfuellen, eur }
  if (typeof module !== 'undefined' && module.exports) module.exports = api
  wurzel.MietangebotPdf = api
})(typeof window !== 'undefined' ? window : globalThis)
