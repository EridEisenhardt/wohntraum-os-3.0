// Öffentliche Schnittstelle für die Stammdaten-Abfrage (QR-Code im Anschreiben an die Mieter, ohne Anmeldung).
// Gespeichert in mieterselbstauskunft (art 'stammdaten'); geprüft über den Link-Schlüssel (selbstauskunft_formular / selbstauskunft_senden).
// Die Angaben landen als Vorschlag im Mieterkonto; dort werden sie bestätigt und übernommen.
import { antwort } from '../_lib/auth'
import { graph, graphBereit } from '../_lib/graph'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const POSTFACH = () => process.env.MS_POSTFACH || 'hausverwaltung@andersmacher.info'
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const kurz = (s, n) => String(s == null ? '' : s).trim().slice(0, n)
const datum = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : ''
const dmy = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : '' }
const mailOk = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)

async function rpc(fn, args) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  const r = await fetch(url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' }, body: JSON.stringify(args), cache: 'no-store' })
  const j = await r.json().catch(() => null)
  if (!r.ok) throw new Error((j && j.message) || ('Datenbankfehler ' + r.status))
  return j
}
async function mail(an, betreff, text) {
  const html = '<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">' + esc(text).replace(/\n/g, '<br>') + '</div>'
  await graph('/users/' + encodeURIComponent(POSTFACH()) + '/sendMail', { method: 'POST', json: { message: { subject: betreff, body: { contentType: 'HTML', content: html }, toRecipients: [{ emailAddress: { address: an } }] }, saveToSentItems: true } })
}
const personen = (a, mitGeb) => (Array.isArray(a) ? a : []).slice(0, 15).map(p => ({ name: kurz(p && p.name, 120), geb: mitGeb ? datum(p && p.geb) : datum(p && p.geb) })).filter(p => p.name)

export async function POST(req) {
  try {
    const b = await req.json().catch(() => ({}))
    const token = kurz(b.t, 80)
    const f = token.length >= 20 ? await rpc('selbstauskunft_formular', { p_token: token }) : null
    const v = f && f.vorbelegt
    if (!v || v.typ !== 'stammdaten') return antwort({ ok: false, error: 'Dieser Link ist ungültig.' }, 404)
    const d = { mieter: v.mieter || '', objekt: v.objekt || '', wohnung: v.wohnung || '', pid: v.pid || '', status: f.status }
    if (b.aktion === 'laden') return antwort({ ok: true, d: { mieter: d.mieter, objekt: d.objekt, wohnung: d.wohnung, status: d.status } })
    if (b.aktion === 'senden') {
      if (b.website) return antwort({ ok: true }) // Spamschutz (verstecktes Feld)
      const m = personen(b.mieter, true), w = personen(b.weitere, true)
      const daten = {
        mieter: m, weitere: w, personen: m.length + w.length,
        telefon: kurz(b.telefon, 60), email: kurz(b.email, 150).toLowerCase(),
        betreuung: !!b.betreuung,
        betreuer: b.betreuung && b.betreuer ? { name: kurz(b.betreuer.name, 120), stelle: kurz(b.betreuer.stelle, 150), telefon: kurz(b.betreuer.telefon, 60), email: kurz(b.betreuer.email, 150).toLowerCase() } : null,
        anmerkung: kurz(b.anmerkung, 2000), datenschutz: !!b.datenschutz, am: new Date().toISOString()
      }
      if (!m.length || m.some(p => !p.geb) || (!daten.telefon && !daten.email) || (daten.email && !mailOk(daten.email)) || (daten.betreuung && !(daten.betreuer && daten.betreuer.name)) || !daten.datenschutz)
        return antwort({ ok: false, error: 'Bitte alle Pflichtfelder ausfüllen.' }, 400)
      if (d.status !== 'offen') return antwort({ ok: false, error: 'Ihre Angaben liegen uns bereits vor. Änderungen bitte an hausverwaltung@andersmacher.info.' }, 400)
      await rpc('selbstauskunft_senden', { p_token: token, p_daten: daten, p_unterschrift: null })
      const we = [d.objekt, d.wohnung].filter(Boolean).join(', ')
      let hinweis = ''
      if (!graphBereit().length) {
        if (daten.email) {
          try {
            await mail(daten.email, 'Eingangsbestätigung: Ihre Mieterdaten', 'Guten Tag,\n\nvielen Dank, Ihre Angaben zum Mietverhältnis ' + we + ' sind bei uns eingegangen. Wir übernehmen sie in Ihre Mieterakte.\n\nSollte sich künftig etwas ändern (zum Beispiel Telefonnummer, Personen im Haushalt oder Betreuung), teilen Sie uns das bitte mit.\n\nMit freundlichen Grüßen\nIhre Hausverwaltung\nWohn(T)raum Rheinhessen')
          } catch (e) { hinweis = 'Bestätigung an den Mieter nicht gesendet: ' + (e.message || e) }
        }
        try {
          const pz = p => p.name + (p.geb ? ' (geb. ' + dmy(p.geb) + ')' : '')
          await mail(POSTFACH(), 'Neue Mieterdaten eingegangen: ' + (d.mieter || '') + ' · ' + we, 'Über den QR-Code im Anschreiben hat ein Mieter seine Daten aktualisiert' + '.\n\n'
            + 'Mietverhältnis (laut OS): ' + (d.mieter || '') + ' · ' + we
            + '\n\nMieter: ' + m.map(pz).join(', ') + '\nTelefon: ' + (daten.telefon || '–') + '\nE-Mail: ' + (daten.email || '–')
            + '\nWeitere Personen im Haushalt: ' + (w.length ? w.map(pz).join(', ') : 'keine') + '\nPersonen insgesamt: ' + daten.personen
            + '\nBetreuung: ' + (daten.betreuer ? [daten.betreuer.name, daten.betreuer.stelle, daten.betreuer.telefon, daten.betreuer.email].filter(Boolean).join(' · ') : 'nein')
            + '\nAnmerkung: ' + (daten.anmerkung || '–')
            + '\n\nDie Angaben stehen im Mieterkonto unter „Neue Angaben des Mieters“ und müssen dort bestätigt werden: https://wohntraum-os-3-0.vercel.app/hausverwaltung/mieterkonten?pid=' + encodeURIComponent(d.pid || '') + (hinweis ? '\n\nHinweis: ' + hinweis : ''))
        } catch (e) { hinweis += ' · Mail an die Hausverwaltung nicht gesendet: ' + (e.message || e) }
      } else hinweis = 'Mailversand nicht eingerichtet.'
      return antwort({ ok: true, hinweis })
    }
    return antwort({ ok: false, error: 'Unbekannte Aktion.' }, 400)
  } catch (e) { return antwort({ ok: false, error: String(e && e.message || e) }, 400) }
}
