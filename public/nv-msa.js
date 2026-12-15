/* Selbstauskünfte aus dem Bereich „Selbstauskünfte“ (Eric) automatisch als Karte ins Board Neuvermietung (Verwalto).
   Karte: neuvermietung/msa-<id der Selbstauskunft>, Verweis msaId. Gibt es schon eine Karte (auch über den Mietinteressenten), wird keine neue angelegt. */
(function(){
  const d10=x=>{const s=String(x||'').slice(0,10);return /^\d{4}-\d\d-\d\d$/.test(s)?s.split('-').reverse().join('.'):'';};
  window.nvMsaKarte=async function(sb,s,von){
    if(!sb||!s||s.art!=='person'||s.karte_id||s.entscheidung==='abgelehnt') return null;
    const id='msa-'+s.id;
    const pf=['neuvermietung/'+id].concat(s.interessent_id?['neuvermietung/'+s.interessent_id]:[]);
    const {data:da}=await sb.from('os_docs').select('pfad,data').eq('app','oc').in('pfad',pf);
    if((da||[]).length) return null;
    const d=s.daten||{}, v=s.vorbelegt||{}, jetzt=new Date().toISOString();
    const k={id,msaId:s.id,anrede:d.anrede||'',vorname:d.vorname||v.vorname||'',name:d.nachname||v.nachname||'',email:d.email||v.email||'',tel:d.telefon||v.telefon||'',
      anschrift:d.adresse||'',personen:d.personen||'',ziel:v.objekt||'',spalte:'selbstauskunft',seit:s.created_at||jetzt,quelle:'Selbstauskünfte',geaendert:jetzt,
      verlauf:[{t:jetzt,von:von||'OS',text:'Aus dem Bereich Selbstauskünfte übernommen (Link von '+(s.erstellt_von||'Eric')+(s.created_at?' am '+d10(s.created_at):'')+')'}]};
    if(v.wohnung&&v.wohnung.einheit_id) k.wohnung={objekt_id:v.wohnung.objekt_id,einheit_id:v.wohnung.einheit_id,label:v.wohnung.label};
    if(d.einzug||v.einzug) k.kalk={beginn:d.einzug||v.einzug};
    if(d.mitbewohner) k.weitere=String(d.mitbewohner).split(/\n+/).join(', ');
    if(s.interessent_id) k.iid=s.interessent_id;
    if((d.dateien||[]).length) k.dateien=d.dateien.map(x=>({pfad:x.pfad,name:x.name,art:'Selbstauskunft',schritt:'selbstauskunft',am:x.am||s.eingegangen_at,von:x.von||''}));
    if(s.entscheidung==='uebernommen') k.freigabeMsa={von:s.entschieden_von||'',am:s.entschieden_at||jetzt};
    const {error}=await sb.from('os_docs').upsert({app:'oc',pfad:'neuvermietung/'+id,data:k,updated_at:jetzt});
    if(error){ console.warn('Neuvermietung-Karte',error.message); return null; }
    return k; };
})();
