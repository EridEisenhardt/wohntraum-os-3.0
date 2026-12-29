'use client'
import { useState, useEffect } from 'react'
export default function JahreszielePage() {
  const [src,setSrc]=useState('/eric-privat-jahresziele.html?v=20261229h')
  useEffect(()=>{ setSrc('/eric-privat-jahresziele.html?v=20261229h'+(window.location.search?'&'+window.location.search.slice(1):'')) },[])
  return (
    <div style={{ margin: '-26px -30px', height: '100vh' }}>
      <iframe
        src={src}
        title="Private Jahresziele"
        style={{ width: '100%', height: '100%', border: 'none' }}
      />
    </div>
  )
}
