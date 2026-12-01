'use client'

import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { Button } from '@/components/ui/button'

export type MultiselectOption = {
  value: string
  label: string
  group?: string
}

type Props = {
  label: string
  options: MultiselectOption[]
  selected: string[]
  onChange: (next: string[]) => void
  className?: string
}

export function MultiselectDropdown({ label, options, selected, onChange, className }: Props) {
  const allValues = options.map((o) => o.value)
  const activeCount = selected.filter((v) => allValues.includes(v)).length
  const isPartial = activeCount > 0 && activeCount < allValues.length

  const toggle = (value: string) => {
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value])
  }

  const groups: { group: string | null; items: MultiselectOption[] }[] = []
  for (const opt of options) {
    const key = opt.group ?? null
    const existing = groups.find((g) => g.group === key)
    if (existing) existing.items.push(opt)
    else groups.push({ group: key, items: [opt] })
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="ghost"
          size="xs"
          className={cn(
            'rounded-full border hover:bg-transparent',
            isPartial
              ? 'border-accent text-accent-text hover:border-accent hover:text-accent-text'
              : 'border-border text-text-secondary hover:border-border-strong hover:text-text-secondary',
            className
          )}
        >
          {label}
          {isPartial && (
            <span className="rounded-full bg-accent px-1.5 text-label font-bold tabular-nums text-text-inverse">
              {activeCount}
            </span>
          )}
          <ChevronDown className="h-3 w-3 text-text-tertiary" />
        </Button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        {/* Altura limitada ao espaço que o Radix mede até a borda da tela; a lista rola e o rodapé fica sempre visível */}
        <DropdownMenu.Content
          className="z-50 flex max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-48 flex-col rounded-lg border border-border bg-bg-surface p-2 shadow-lg"
          sideOffset={6}
          collisionPadding={8}
          align="start"
        >
          <div className="min-h-0 overflow-y-auto">
            {groups.map(({ group, items }, gi) => (
              <div key={group ?? '__root'}>
                {gi > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
                {group && (
                  <DropdownMenu.Label className="px-2 py-1 text-label text-text-tertiary">
                    {group}
                  </DropdownMenu.Label>
                )}
                {items.map((opt) => {
                  const checked = selected.includes(opt.value)
                  return (
                    // CheckboxItem, não Label + checkbox nativo: controle focável dentro do item rouba o foco do menu (#243)
                    <DropdownMenu.CheckboxItem
                      key={opt.value}
                      checked={checked}
                      onCheckedChange={() => toggle(opt.value)}
                      onSelect={(e) => e.preventDefault()}
                      className="group flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-caption font-medium text-text-primary outline-none transition duration-fast hover:bg-bg-subtle focus:bg-bg-subtle"
                    >
                      <span
                        aria-hidden
                        className="flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-sm border border-border-strong bg-bg-input text-text-inverse group-data-[state=checked]:border-accent group-data-[state=checked]:bg-accent"
                      >
                        <DropdownMenu.ItemIndicator>
                          <Check className="h-3 w-3" strokeWidth={3} />
                        </DropdownMenu.ItemIndicator>
                      </span>
                      {opt.label}
                    </DropdownMenu.CheckboxItem>
                  )
                })}
              </div>
            ))}
          </div>

          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <div className="flex justify-between px-2 py-1">
            <DropdownMenu.Item
              asChild
              onSelect={(e) => {
                e.preventDefault()
                onChange([])
              }}
            >
              <Button
                variant="ghost"
                size="xs"
                className="text-text-tertiary hover:bg-transparent hover:text-text-secondary focus:bg-bg-subtle"
              >
                Limpar
              </Button>
            </DropdownMenu.Item>
            <DropdownMenu.Item
              asChild
              onSelect={(e) => {
                e.preventDefault()
                onChange(allValues)
              }}
            >
              <Button
                variant="ghost"
                size="xs"
                className="text-accent-text hover:bg-transparent hover:opacity-80 focus:bg-bg-subtle"
              >
                Todos
              </Button>
            </DropdownMenu.Item>
          </div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
