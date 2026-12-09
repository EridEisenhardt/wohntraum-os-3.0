/* Aktueller Basiszinssatz (§ 247 BGB) für das Wohntraum OS.
   Feste Werte plus die im Mahnlauf eingetragenen neuen Sätze (os_docs oc/stamm/mahnung, Feld bz: [{ab, satz}]).
   Aufruf: const {satz, ab} = await osBasiszins(supabaseClient, datum?) */
(function () {
  const FEST = [['2024-07-01', 3.37], ['2025-01-01', 2.27], ['2025-07-01', 1.27], ['2026-01-01', 1.27], ['2026-07-01', 1.52]]
  window.osBasiszins = async function (sb, datum) {
    const tag = datum || new Date().toISOString().slice(0, 10), m = {}
    for (const [a, v] of FEST) m[a] = v
    try { const { data } = await sb.from('os_docs').select('data').eq('app', 'oc').eq('pfad', 'stamm/mahnung').maybeSingle(); for (const z of ((data && data.data && data.data.bz) || [])) if (z && z.ab && z.satz != null) m[z.ab] = Number(z.satz) } catch (e) {}
    let satz = FEST[0][1], ab = FEST[0][0]
    for (const [a, v] of Object.entries(m).sort((x, y) => x[0] < y[0] ? -1 : 1)) if (a <= tag) { satz = v; ab = a }
    return { satz, ab }
  }
})()
