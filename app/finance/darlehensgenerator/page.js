'use client'
import { useEffect, useState } from 'react'
export default function DarlehensgeneratorPage() {
  const [src,setSrc]=useState('/darlehen-generator.html?v=20261216a')
  useEffect(()=>{ setSrc('/darlehen-generator.html?v=20261216a'+(window.location.search?'&'+window.location.search.slice(1):'')) },[])
  return (
    <div style={{ margin: '-26px -30px', height: '100vh' }}>
      <iframe
        src={src}
        title="Darlehensgenerator"
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      />
    </div>
  )
}
