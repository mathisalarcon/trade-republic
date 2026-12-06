"use client"

import * as React from "react"

/**
 * État de la sidebar : réduite sur desktop, ouverte en panneau sur mobile.
 *
 * La réduction est persistée dans `localStorage` et restituée **avant le
 * premier paint** par `SidebarInitScript`, qui pose l’attribut lu par le CSS
 * (`html[data-sidebar="collapsed"]`). La largeur est donc correcte dès la
 * première image, et l’état React ne pilote que les comportements
 * (tooltips, panneau mobile) : aucun écart d’hydratation possible.
 */

const STORAGE_KEY = "aurion.sidebar.collapsed"

type SidebarContextValue = {
  collapsed: boolean
  toggleCollapsed: () => void
  mobileOpen: boolean
  setMobileOpen: (open: boolean) => void
}

const SidebarContext = React.createContext<SidebarContextValue | null>(null)

/** Script exécuté avant le paint : restitue l’état réduit sans clignotement. */
function SidebarInitScript() {
  const script = `try{if(localStorage.getItem(${JSON.stringify(STORAGE_KEY)})==="1"){document.documentElement.dataset.sidebar="collapsed"}}catch(e){}`
  return <script dangerouslySetInnerHTML={{ __html: script }} />
}

/**
 * L’attribut sur `<html>` est la source de vérité : React s’y abonne plutôt
 * que d’en tenir une copie. `useSyncExternalStore` gère l’écart entre le
 * rendu serveur (toujours déplié) et l’état réel au montage.
 */
const listeners = new Set<() => void>()

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange)
  return () => listeners.delete(onChange)
}

function getSnapshot(): boolean {
  return document.documentElement.dataset.sidebar === "collapsed"
}

function getServerSnapshot(): boolean {
  return false
}

function SidebarProvider({ children }: { children: React.ReactNode }) {
  const collapsed = React.useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const [mobileOpen, setMobileOpen] = React.useState(false)

  const toggleCollapsed = React.useCallback(() => {
    const root = document.documentElement
    const next = root.dataset.sidebar !== "collapsed"
    if (next) root.dataset.sidebar = "collapsed"
    else delete root.dataset.sidebar

    try {
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0")
    } catch {
      // Mode privé ou stockage plein : l’état reste valable pour la session.
    }

    for (const listener of listeners) listener()
  }, [])

  const value = React.useMemo(
    () => ({ collapsed, toggleCollapsed, mobileOpen, setMobileOpen }),
    [collapsed, toggleCollapsed, mobileOpen]
  )

  return <SidebarContext.Provider value={value}>{children}</SidebarContext.Provider>
}

function useSidebar(): SidebarContextValue {
  const context = React.useContext(SidebarContext)
  if (!context) throw new Error("useSidebar must be used inside <SidebarProvider>")
  return context
}

export { SidebarProvider, SidebarInitScript, useSidebar }
