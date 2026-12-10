// Öffentliche Schnittstelle für den Ratenzahlungsantrag aus einer Mahnung (ohne Anmeldung).
// Geprüft wird über den Link-Schlüssel in der Datenbank (rz_formular / rz_einreichen).
// Nach dem Absenden: Eingangsbestätigung an den Mieter und eine Mail mit allen Daten an die Hausverwaltung.
import { antwort } from '../_lib/auth'
import { graph, graphBereit } from '../_lib/graph'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const POSTFACH = () => process.env.MS_POSTFACH || 'hausverwaltung@andersmacher.info'
const ART = { miete: 'offene Mietforderungen', kaution: 'offene Mietkaution', bka: 'Nachzahlung aus der Betriebskostenabrechnung' }
const eur = n => (Number(n) || 0).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
const dmy = d => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? m[3] + '.' + m[2] + '.' + m[1] : String(d || '') }
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const kurz = (s, n) => String(s == null ? '' : s).trim().slice(0, n)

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

export async function POST(req) {
  try {
    const b = await req.json().catch(() => ({}))
    const token = kurz(b.t, 80)
    if (b.aktion === 'laden') {
      const d = await rpc('rz_formular', { p_token: token })
      return d ? antwort({ ok: true, d }) : antwort({ ok: false, error: 'Dieser Link ist ungültig.' }, 404)
    }
    if (b.aktion === 'senden') {
      if (b.website) return antwort({ ok: true }) // Spamschutz (verstecktes Feld)
      const daten = { name: kurz(b.name, 150), adresse: kurz(b.adresse, 250), email: kurz(b.email, 150), telefon: kurz(b.telefon, 60), rate: kurz(b.rate, 20), beginn: kurz(b.beginn, 10), begruendung: kurz(b.begruendung, 2000), datenschutz: !!b.datenschutz, am: new Date().toISOString() }
      if (!daten.name || !daten.adresse || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(daten.email) || !daten.rate || !/^\d{4}-\d{2}-\d{2}$/.test(daten.beginn) || !daten.datenschutz) return antwort({ ok: false, error: 'Bitte alle Pflichtfelder ausfüllen.' }, 400)
      const d = await rpc('rz_einreichen', { p_token: token, p_daten: daten })
      const zins = (Number(d.basiszins) || 0) + (Number(d.zuschlag) || 0), zt = zins ? zins.toLocaleString('de-DE', { maximumFractionDigits: 2 }) + ' % p.a.' : ''
      const was = ART[d.art] || ART.miete, we = [d.objekt, d.wohnung].filter(Boolean).join(', ')
      let mailFehler = ''
      if (!graphBereit().length) {
        try {
          await mail(daten.email, 'Eingangsbestätigung: Ihr Antrag auf Ratenzahlung', 'Guten Tag ' + daten.name + ',\n\nvielen Dank, Ihr Antrag auf Ratenzahlung ist bei uns eingegangen:\n\n'
            + 'Forderung: ' + eur(d.forderung) + ' (' + was + (d.mahnung ? ', ' + (/^MA-/.test(d.mahnung) ? 'Mahnung ' : '') + d.mahnung : '') + ')\nMietobjekt: ' + we + '\nGewünschte Rate: ' + daten.rate + ' € monatlich\nBeginn: ' + dmy(daten.beginn)
            + (zt ? '\n\nBitte beachten Sie: Auf die offene Forderung berechnen wir während der Ratenzahlung Zinsen von derzeit ' + zt + ' (Basiszinssatz zuzüglich 5 Prozentpunkte).' : '')
            + '\n\nWir prüfen Ihren Antrag und erstellen die Ratenzahlungsvereinbarung. Sie erhalten sie in einer separaten E-Mail über DocuSign zur Unterschrift. Erst mit Ihrer Unterschrift ist die Vereinbarung gültig.\n\nBitte zahlen Sie bis dahin, soweit es Ihnen möglich ist, bereits die gewünschte Rate.\n\nMit freundlichen Grüßen\nIhre Hausverwaltung\nWohn(T)raum Rheinhessen')
        } catch (e) { mailFehler = 'Bestätigung an den Mieter nicht gesendet: ' + (e.message || e) }
        try {
          await mail(POSTFACH(), 'Neuer Antrag auf Ratenzahlung: ' + daten.name + ' · ' + we, 'Über den Link in einem Schreiben (Mahnung oder Abrechnung) ist ein Antrag auf Ratenzahlung eingegangen.\n\n'
            + 'Mieter (laut OS): ' + (d.mieter || '') + '\nName (Antrag): ' + daten.name + '\nAnschrift: ' + daten.adresse + '\nE-Mail: ' + daten.email + '\nTelefon: ' + (daten.telefon || '–')
            + '\n\nMietobjekt: ' + we + '\nArt: ' + was + '\nSchreiben: ' + (d.mahnung || '–') + '\nForderung: ' + eur(d.forderung) + '\nGewünschte Rate: ' + daten.rate + ' € monatlich\nBeginn: ' + dmy(daten.beginn) + (zt ? '\nZinssatz: ' + zt : '')
            + '\nBegründung: ' + (daten.begruendung || '–')
            + '\n\nDer Antrag steht im Register Ratenzahlungen mit Status „beantragt“: https://wohntraum-os-3-0.vercel.app/vermietung/zahlungsvereinbarung-register\nBitte prüfen, die Vereinbarung erstellen und per DocuSign versenden.' + (mailFehler ? '\n\nHinweis: ' + mailFehler : ''))
        } catch (e) { mailFehler += ' · Mail an die Hausverwaltung nicht gesendet: ' + (e.message || e) }
      } else mailFehler = 'Mailversand nicht eingerichtet.'
      return antwort({ ok: true, hinweis: mailFehler || '' })
    }
    return antwort({ ok: false, error: 'Unbekannte Aktion.' }, 400)
  } catch (e) { return antwort({ ok: false, error: String(e && e.message || e) }, 400) }
}
