import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      shadow: ["raised", "cta", "overlay"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDiscoveryTime(timeTakenMs: number): string {
  if (!Number.isFinite(timeTakenMs) || timeTakenMs <= 0) return "0s"
  const totalSeconds = timeTakenMs / 1000
  if (totalSeconds < 60) {
    return totalSeconds < 10
      ? `${totalSeconds.toFixed(1)}s`
      : `${Math.round(totalSeconds)}s`
  }
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = Math.round(totalSeconds - minutes * 60)
  return seconds === 0 ? `${minutes}m` : `${minutes}m${seconds}s`
}
