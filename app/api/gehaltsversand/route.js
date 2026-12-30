// Gehaltsabrechnungen an Mitarbeiter senden (Microsoft Graph).
// Absender: MS_ABSENDER_LOHN (Standard ramona@andersmacher.info). Braucht die Anwendungsberechtigung Mail.Send für dieses Postfach.
// Der Anhang (einzelne Abrechnung als PDF) wird im Browser aus der Lohnauswertung herausgetrennt und als Base64 mitgeschickt.
import { angemeldet, antwort } from '../_lib/auth'
import { graph, graphBereit } from '../_lib/graph'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const ABSENDER = () => process.env.MS_ABSENDER_LOHN || 'ramona@andersmacher.info'
const mailOk = s => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)
const html = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')

export async function POST(req) {
  const u = await angemeldet(req)
  if (!u) return antwort({ error: 'Bitte im Wohntraum OS anmelden.' }, 401)
  if (!graphBereit()) return antwort({ error: 'Microsoft ist nicht eingerichtet.' }, 500)
  let b
  try { b = await req.json() } catch { return antwort({ error: 'Ungültige Anfrage.' }, 400) }
  const an = String(b.an || '').trim()
  if (!mailOk(an)) return antwort({ error: 'Ungültige E-Mail-Adresse: ' + an }, 400)
  const d = b.datei || {}
  const name = String(d.name || 'Gehaltsabrechnung.pdf').replace(/[\\/:*?"<>|]/g, '_')
  const b64 = String(d.base64 || '')
  if (!b64) return antwort({ error: 'Der Anhang fehlt.' }, 400)
  if (b64.length > 4000000) return antwort({ error: 'Der Anhang ist zu groß.' }, 400)
  try {
    await graph('/users/' + encodeURIComponent(ABSENDER()) + '/sendMail', {
      method: 'POST',
      json: {
        message: {
          subject: String(b.betreff || 'Gehaltsabrechnung'),
          body: { contentType: 'HTML', content: '<div style="font-family:Calibri,Arial,sans-serif;font-size:11pt">' + html(b.text) + '</div>' },
          toRecipients: [{ emailAddress: { address: an } }],
          attachments: [{ '@odata.type': '#microsoft.graph.fileAttachment', name, contentType: 'application/pdf', contentBytes: b64 }],
        },
        saveToSentItems: true,
      },
    })
    return antwort({ ok: true, von: ABSENDER() })
  } catch (e) {
    return antwort({ error: (e && e.message) || String(e) }, (e && e.status) || 500)
  }
}
