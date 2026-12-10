export const appRoleLabel = {
  admin: 'Admin',
  hausverwaltung: 'Hausverwaltung',
  hausmeister: 'Hausmeister',
  hausmeisterdienst: 'Hausmeisterdienst',
  fremddienstleister: 'Fremddienstleister',
  // frühere Rollen (nicht mehr auswählbar, nur zur Anzeige)
  backoffice: 'Backoffice & Buchhaltung (alt)',
  vertrieb: 'Vertrieb (alt)',
  makler: 'Makler (alt)',
  bauleiter: 'Bauleiter (alt)',
  investor: 'Investorenansicht (alt)'
}
export const appRoleDesc = {
  admin: 'Vollzugriff inkl. Löschen, Rechteverwaltung und Nutzeranlage',
  hausverwaltung: 'Sieht automatisch den Bereich Hausverwaltung, weitere Rechte über die Nutzerverwaltung',
  hausmeister: 'Hausmeister vor Ort – Rechte über die Nutzerverwaltung freischalten',
  hausmeisterdienst: 'Eigener Hausmeisterdienst – Rechte über die Nutzerverwaltung freischalten',
  fremddienstleister: 'Externer Dienstleister – sieht nur, was in der Nutzerverwaltung freigegeben ist',
  backoffice: 'Frühere Rolle – bitte auf eine der neuen Rollen umstellen',
  vertrieb: 'Frühere Rolle – bitte auf eine der neuen Rollen umstellen',
  makler: 'Frühere Rolle – bitte auf eine der neuen Rollen umstellen',
  bauleiter: 'Frühere Rolle – bitte auf eine der neuen Rollen umstellen',
  investor: 'Frühere Rolle – bitte auf eine der neuen Rollen umstellen'
}
export const APP_ROLES = ['admin', 'hausverwaltung', 'hausmeister', 'hausmeisterdienst', 'fremddienstleister']

// Module = fachliche Bereiche, für die Rechte vergeben werden.
export const APP_MODULES = [
  { key: 'dashboards', label: 'Dashboards & Portfolio', hint: 'GF-Dashboard, Portfolio, Strategie, Baustandard' },
  { key: 'crm', label: 'CRM & Tickets', hint: 'Kontakte, Deals, Ticketsystem' },
  { key: 'aktivitaeten', label: 'Aktivitäten & Reparaturen', hint: 'Aufgaben, Mieter-/Reparaturmeldungen' },
  { key: 'ankauf', label: 'Ankauf / Akquise', hint: 'Immobilien-Akquise' },
  { key: 'vermietung', label: 'Vermietung', hint: 'Mietinteressenten, Wohnungsvermietung, laufende, Steckbrief' },
  { key: 'ratenzahlung', label: 'Ratenzahlung', hint: 'Zahlungsvereinbarungen' },
  { key: 'controlling', label: 'Rechnungen & Controlling', hint: 'Fixkosten, Rechnungen Unternehmen, Statistik, Monatswechsel' },
  { key: 'personal', label: 'Personal', hint: 'Lohn, Urlaub, Krankheit, Personalakte, Arbeitsstunden, Stundenzettel' },
  { key: 'finance', label: 'Finance & Bank', hint: 'Darlehen, Selbstauskunft, Reporting, Steuer/Bilanz, Liquidität' },
  { key: 'produktivitaet', label: 'Produktivität', hint: 'Tracking, Wochenplanung, GPM, Statusbericht, Stundengehalt' },
  { key: 'dokumente', label: 'Dokumente & Stammdaten', hint: 'Dokumente, Stammdaten Kontakte/Firmen' }
]

export const PERM_LEVELS = [
  { key: 'sehen', label: 'Sehen' },
  { key: 'lesen', label: 'Lesen' },
  { key: 'schreiben', label: 'Schreiben' },
  { key: 'bearbeiten', label: 'Bearbeiten' },
  { key: 'loeschen', label: 'Löschen' }
]
