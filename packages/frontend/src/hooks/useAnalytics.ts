import { useEffect } from 'react'
import { useConsentStore } from '@/stores/consentStore'

const UMAMI_ORIGIN = 'https://umami.battistella.ovh'
const WEBSITE_ID = 'b621662e-113a-4342-bd48-c2d16f849a5c'
const SCRIPTS = ['stats.js', 'recorder.js']

let isLoaded = false

function loadUmami(): void {
  if (isLoaded) return
  isLoaded = true
  for (const file of SCRIPTS) {
    const script = document.createElement('script')
    script.src = `${UMAMI_ORIGIN}/${file}`
    script.defer = true
    script.dataset.websiteId = WEBSITE_ID
    document.head.append(script)
  }
}

export function useAnalytics(): void {
  const isAllowed = useConsentStore((s) => s.analytics)

  useEffect(() => {
    if (!import.meta.env.PROD) return
    if (isAllowed === true) loadUmami()
    else if (isAllowed === false && isLoaded) window.location.reload()
  }, [isAllowed])
}
