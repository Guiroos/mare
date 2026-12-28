'use client'

import { useId, useState, useRef, useEffect } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils/cn'

export type ComboboxOption = {
  value: string
  label: string
}

export type ComboboxGroup = {
  id: string
  label: string
  options: ComboboxOption[]
}

type Props = {
  id?: string
  groups?: ComboboxGroup[]
  options?: ComboboxOption[]
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  error?: boolean
  className?: string
  'aria-describedby'?: string
  'aria-invalid'?: boolean
  'aria-required'?: boolean
}

export function Combobox({
  id,
  groups,
  options,
  value,
  onValueChange,
  placeholder = 'Buscar...',
  error,
  className,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-required': ariaRequired,
}: Props) {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(0)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // Base própria via useId(), não o `id` externo do Field: o Combobox pode ser
  // montado várias vezes na mesma tela (uma linha por pessoa em SplitSection) e
  // aria-activedescendant resolve para o primeiro nó com aquele id no documento —
  // ids colididos fariam o campo de uma instância apontar para a opção de outra.
  const baseId = useId()
  const listId = `${baseId}-listbox`
  const optionId = (idx: number) => `${baseId}-option-${idx}`

  const flatOptions: ComboboxOption[] = groups ? groups.flatMap((g) => g.options) : (options ?? [])
  const selectedOption = flatOptions.find((o) => o.value === value)

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current)
    }
  }, [])

  const filtered = query
    ? flatOptions.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    : flatOptions

  const filteredGroups: ComboboxGroup[] = groups
    ? groups
        .map((g) => ({
          ...g,
          options: g.options.filter((o) => filtered.some((f) => f.value === o.value)),
        }))
        .filter((g) => g.options.length > 0)
    : [{ id: '__flat__', label: '', options: filtered }]

  const visibleOptions = filteredGroups.flatMap((g) => g.options)
  const optionIndexMap = new Map(visibleOptions.map((o, i) => [o.value, i]))

  // Keep highlighted option scrolled into view during keyboard navigation
  useEffect(() => {
    if (!listRef.current) return
    const el = listRef.current.querySelector<HTMLElement>('[data-highlighted="true"]')
    el?.scrollIntoView({ block: 'nearest' })
  }, [highlightedIndex])

  const handleSelect = (option: ComboboxOption) => {
    onValueChange(option.value)
    setQuery(option.label)
    setIsOpen(false)
  }

  const handleClear = () => {
    onValueChange('')
    setQuery('')
    setHighlightedIndex(0)
    setIsOpen(true)
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value)
    if (value) onValueChange('')
    setHighlightedIndex(0)
    setIsOpen(true)
  }

  const handleFocus = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    setHighlightedIndex(0)
    setIsOpen(true)
  }

  const handleBlur = () => {
    closeTimer.current = setTimeout(() => setIsOpen(false), 150)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown') {
        e.preventDefault()
        setIsOpen(true)
      }
      return
    }
    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault()
        setHighlightedIndex((i) => Math.min(i + 1, visibleOptions.length - 1))
        break
      case 'ArrowUp':
        e.preventDefault()
        setHighlightedIndex((i) => Math.max(i - 1, 0))
        break
      case 'Enter':
        if (visibleOptions[highlightedIndex]) {
          e.preventDefault()
          handleSelect(visibleOptions[highlightedIndex])
        }
        break
      case 'Escape':
        setIsOpen(false)
        break
    }
  }

  const showGroups = !!groups

  return (
    <div className={cn('space-y-1', className)}>
      <div className="relative">
        <Input
          id={id}
          role="combobox"
          aria-expanded={isOpen && visibleOptions.length > 0}
          data-open={isOpen ? 'true' : undefined}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            isOpen && visibleOptions[highlightedIndex] ? optionId(highlightedIndex) : undefined
          }
          value={selectedOption ? selectedOption.label : query}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          error={error}
          autoComplete="off"
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid}
          aria-required={ariaRequired}
        />
        {value && (
          <Button
            variant="ghost"
            size="icon"
            type="button"
            aria-label="Limpar seleção"
            className="absolute right-2 top-1/2 h-7 w-7 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
            onMouseDown={(e) => {
              e.preventDefault()
              handleClear()
            }}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      {isOpen && (
        <div className="overflow-hidden rounded-md border border-border bg-bg-surface shadow-sm">
          {/* Fora do role="listbox" abaixo: listbox só aceita option/group como
              filho (aria-required-children). Sempre montado enquanto isOpen,
              mesmo sem mensagem — região viva precisa existir na árvore antes
              do conteúdo mudar para o anúncio ser confiável; texto entrando no
              mesmo commit de render que o role não garante o anúncio. */}
          <p
            role="status"
            className={
              visibleOptions.length === 0 ? 'px-3 py-2 text-small text-text-tertiary' : undefined
            }
          >
            {visibleOptions.length === 0 ? 'Nenhum resultado encontrado' : ''}
          </p>
          {visibleOptions.length > 0 && (
            <div ref={listRef} id={listId} role="listbox" className="max-h-48 overflow-y-auto">
              {filteredGroups.map((group) => (
                <div
                  key={group.id}
                  role={showGroups && group.label ? 'group' : undefined}
                  aria-label={showGroups && group.label ? group.label : undefined}
                >
                  {showGroups && group.label && (
                    <p className="bg-bg-subtle px-3 py-1.5 text-caption font-medium text-text-tertiary">
                      {group.label}
                    </p>
                  )}
                  {group.options.map((option) => {
                    const idx = optionIndexMap.get(option.value) ?? -1
                    const isHighlighted = idx === highlightedIndex
                    const isSelected = value === option.value
                    return (
                      <Button
                        key={option.value}
                        variant="ghost"
                        type="button"
                        id={optionId(idx)}
                        role="option"
                        aria-selected={isSelected}
                        // O padrão aria-activedescendant exige que o foco de DOM
                        // fique sempre no <input> — uma opção tabulável quebra
                        // isso: Tab a partir do campo focaria o <button>, disparando
                        // o onBlur/timer que desmonta a lista com o foco dentro dela.
                        tabIndex={-1}
                        data-highlighted={isHighlighted ? 'true' : undefined}
                        className={cn(
                          'h-9 w-full justify-start rounded-sm px-3 text-body font-normal transition-colors duration-fast',
                          isHighlighted && !isSelected && 'bg-bg-subtle',
                          isSelected && 'bg-accent-subtle text-accent-text hover:bg-accent-subtle'
                        )}
                        onMouseEnter={() => setHighlightedIndex(idx)}
                        onMouseDown={(e) => {
                          e.preventDefault()
                          handleSelect(option)
                        }}
                      >
                        {option.label}
                      </Button>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
