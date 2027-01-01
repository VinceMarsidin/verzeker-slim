import { useSyncExternalStore } from 'react'

// Onthoudt of een beheerder de site als gewone gebruiker bekijkt.
// sessionStorage: blijft bestaan na verversen, verdwijnt bij sluiten van het tabblad.
const KEY = 'verzekerslim-preview'
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function setPreviewMode(aan: boolean) {
  if (aan) sessionStorage.setItem(KEY, '1')
  else sessionStorage.removeItem(KEY)
  for (const listener of listeners) listener()
}

export function usePreviewMode() {
  return useSyncExternalStore(
    subscribe,
    () => sessionStorage.getItem(KEY) === '1',
    () => false, // op de server altijd uit
  )
}
