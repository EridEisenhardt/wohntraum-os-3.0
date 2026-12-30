'use client'
import { useState, useEffect } from 'react'
export default function JahresplanerPage() {
  const [src,setSrc]=useState('/jahresplaner.html?v=20261229a')
  useEffect(()=>{ setSrc('/jahresplaner.html?v=20261229a'+(window.location.search?'&'+window.location.search.slice(1):'')) },[])
  return (
    <div style={{ margin: '-26px -30px', height: '100vh' }}>
      <iframe
        src={src}
        title="Jahresplaner"
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </div>
  )
}
