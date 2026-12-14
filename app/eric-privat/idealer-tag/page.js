'use client'
import { useEffect, useState } from 'react'
export default function IdealerTagPage() {
  const [src,setSrc]=useState('/idealer-tag.html?v=20261214a')
  useEffect(()=>{ setSrc('/idealer-tag.html?v=20261214a'+(window.location.search?'&'+window.location.search.slice(1):'')) },[])
  return (
    <div style={{ margin: '-26px -30px', height: '100vh' }}>
      <iframe
        src={src}
        title="Idealer Tag"
        style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
      />
    </div>
  )
}
