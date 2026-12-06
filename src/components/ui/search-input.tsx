import { Search } from "lucide-react"
import { cn } from "@/lib/utils"

/**
 * Search input — recherche globale et filtres de tableaux.
 * Dérivé de `Input` : même hauteur, même surface `sunken`, icône en préfixe
 * et raccourci clavier optionnel en suffixe.
 */
type SearchInputProps = Omit<React.ComponentProps<"input">, "size" | "type"> & {
  /** Raccourci affiché à droite. Ex. `⌘K`. Purement indicatif. */
  shortcut?: string
  containerClassName?: string
  inputSize?: "s" | "m"
}

function SearchInput({
  className,
  containerClassName,
  shortcut,
  inputSize = "m",
  placeholder = "Search",
  ...props
}: SearchInputProps) {
  return (
    <div
      data-slot="search-input"
      className={cn(
        "flex items-center gap-2 overflow-hidden rounded-md border border-line bg-sunken px-3",
        "transition-colors duration-(--duration-micro) ease-charte",
        "focus-within:border-line-focus focus-within:shadow-focus",
        inputSize === "s" ? "h-8" : "h-10",
        containerClassName
      )}
    >
      <Search className="size-4 shrink-0 text-ink-tertiary" aria-hidden />
      <input
        type="search"
        placeholder={placeholder}
        className={cn(
          "type-body-m min-w-0 flex-1 bg-transparent text-ink outline-none",
          "placeholder:text-ink-tertiary",
          "focus-visible:shadow-none",
          "[&::-webkit-search-cancel-button]:appearance-none",
          className
        )}
        {...props}
      />
      {shortcut ? (
        <kbd
          className="type-data-s hidden shrink-0 rounded-xs border border-line bg-subtle px-1.5 py-0.5 text-ink-tertiary md:inline-block"
          aria-hidden
        >
          {shortcut}
        </kbd>
      ) : null}
    </div>
  )
}

export { SearchInput }
