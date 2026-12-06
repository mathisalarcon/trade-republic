"use client"

import { ThemeProvider as NextThemesProvider } from "next-themes"

/**
 * Thème — stratégie `class` : next-themes pose `.light` / `.dark` sur `<html>`,
 * ce que la charte attend déjà (cf. globals.css, sections 02).
 * Dark reste le thème par défaut (sessions longues, salles de marché), mais
 * « system » est disponible pour qui le choisit.
 */
function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      {children}
    </NextThemesProvider>
  )
}

export { ThemeProvider }
