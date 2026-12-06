import { cn } from "@/lib/utils"

/**
 * 05 — Composants · Input
 *
 * Champ de saisie numérique (montant, prix limite). Valeur en monospace,
 * unité en suffixe. États : default · focus · error.
 */
type InputProps = Omit<React.ComponentProps<"input">, "size"> & {
  label?: string
  /** Unité affichée en suffixe. Ex. `BTC`. */
  suffix?: string
  /** Texte d’aide sous le champ. Ex. `Solde disponible : 1,8420 BTC`. */
  hint?: string
  /** Message d’erreur : remplace `hint` et bascule le champ en état error. */
  error?: string
  containerClassName?: string
}

function Input({
  className,
  containerClassName,
  label,
  suffix,
  hint,
  error,
  id,
  ...props
}: InputProps) {
  const inputId = id ?? props.name
  const invalid = Boolean(error)

  return (
    <div data-slot="input" className={cn("flex w-80 flex-col gap-2", containerClassName)}>
      {label ? (
        <label htmlFor={inputId} className="type-label-s text-ink-secondary">
          {label}
        </label>
      ) : null}

      <div
        data-slot="input-field"
        className={cn(
          "flex h-11 items-center gap-2 overflow-hidden rounded-md bg-sunken px-3.5",
          "border border-line",
          "transition-shadow duration-(--duration-micro) ease-charte",
          invalid
            ? "border-[1.5px] border-line-bear"
            : "focus-within:border-[1.5px] focus-within:border-line-focus focus-within:shadow-focus"
        )}
      >
        <input
          id={inputId}
          aria-invalid={invalid || undefined}
          aria-describedby={error || hint ? `${inputId}-hint` : undefined}
          className={cn(
            "type-data-m min-w-0 flex-1 bg-transparent text-ink outline-none",
            "placeholder:text-ink-tertiary disabled:text-ink-disabled",
            // Le ring de focus est porté par le conteneur.
            "focus-visible:shadow-none",
            className
          )}
          {...props}
        />
        {suffix ? <span className="type-label-m shrink-0 text-ink-tertiary">{suffix}</span> : null}
      </div>

      {error || hint ? (
        <p
          id={`${inputId}-hint`}
          className={cn("type-body-s", invalid ? "text-ink-bear" : "text-ink-tertiary")}
        >
          {error ?? hint}
        </p>
      ) : null}
    </div>
  )
}

export { Input }
