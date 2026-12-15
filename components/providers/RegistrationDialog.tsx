'use client'

import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { TransactionForm } from '@/components/forms/TransactionForm'
import { FormLoadState } from '@/components/forms/FormLoadState'
import { useRegistrationFormData } from '@/components/forms/useRegistrationFormData'
import { useMediaQuery } from '@/hooks/use-media-query'

type CategoryGroup = {
  id: string
  name: string
  categories: { id: string; name: string }[]
}

type Account = {
  id: string
  name: string
  type: string
}

type InvestmentType = {
  id: string
  name: string
}

type Person = {
  id: string
  name: string
}

type Trip = {
  id: string
  name: string
}

type RegistrationDialogCtx = {
  open: (month?: string, date?: string) => void
}

const ctx = createContext<RegistrationDialogCtx>({ open: () => {} })

export function useRegistrationDialog() {
  return useContext(ctx)
}

function FormContent({
  formData,
  status,
  onRetry,
  month,
  date,
  onSuccess,
  categoryVariant,
}: {
  formData: {
    categoryGroups: CategoryGroup[]
    accounts: Account[]
    investmentTypes: InvestmentType[]
    people: Person[]
    trips: Trip[]
  } | null
  status: 'loading' | 'error' | 'ready'
  onRetry: () => void
  month: string | undefined
  date: string | undefined
  onSuccess: () => void
  categoryVariant: 'grid' | 'select' | 'combobox'
}) {
  if (!formData) {
    return <FormLoadState status={status === 'error' ? 'error' : 'loading'} onRetry={onRetry} />
  }
  return (
    <TransactionForm
      categoryGroups={formData.categoryGroups}
      accounts={formData.accounts}
      investmentTypes={formData.investmentTypes}
      people={formData.people}
      trips={formData.trips}
      defaultMonth={month}
      defaultDate={date}
      onSuccess={onSuccess}
      categoryVariant={categoryVariant}
    />
  )
}

export function RegistrationDialogProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)
  const [month, setMonth] = useState<string | undefined>()
  const [date, setDate] = useState<string | undefined>()
  // Recarrega a cada abertura: o provider vive no layout e sobrevive à navegação, então
  // viagem/categoria/conta criada em outra página não apareceria. O dado anterior segue
  // na tela enquanto o novo chega, sem voltar ao "Carregando...".
  const { data: formData, status, retry } = useRegistrationFormData(isOpen)
  const isDesktop = useMediaQuery('(min-width: 1024px)')

  const openDialog = useCallback(
    (defaultMonth?: string, defaultDate?: string) => {
      setMonth(defaultMonth)
      setDate(defaultDate)
      setIsOpen(true)
      // Descarta erro antigo: sem isto, reabrir mostra o alerta até o novo fetch responder.
      retry()
    },
    [retry]
  )

  return (
    <ctx.Provider value={{ open: openDialog }}>
      {children}

      {isDesktop ? (
        <Dialog open={isOpen} onOpenChange={setIsOpen}>
          <DialogContent className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden p-0">
            <DialogHeader className="flex-shrink-0 px-6 pt-6">
              <DialogTitle>Novo lançamento</DialogTitle>
            </DialogHeader>
            <div className="flex-1 overflow-y-auto px-6 pb-6">
              <FormContent
                formData={formData}
                status={status}
                onRetry={retry}
                month={month}
                date={date}
                onSuccess={() => setIsOpen(false)}
                categoryVariant="combobox"
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : (
        <Drawer open={isOpen} onOpenChange={setIsOpen}>
          <DrawerContent className="max-h-[92dvh]">
            <DrawerHeader>
              <DrawerTitle>Novo lançamento</DrawerTitle>
            </DrawerHeader>
            <div className="overflow-y-auto px-4 pb-6">
              <FormContent
                formData={formData}
                status={status}
                onRetry={retry}
                month={month}
                date={date}
                onSuccess={() => setIsOpen(false)}
                categoryVariant="combobox"
              />
            </div>
          </DrawerContent>
        </Drawer>
      )}
    </ctx.Provider>
  )
}
