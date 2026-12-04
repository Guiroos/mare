import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getGoalsWithProgress, getInvestmentTypesForGoals } from '@/lib/queries/goals'
import { GoalDialog } from '@/components/metas/GoalDialog'
import { MetasList } from '@/components/metas/MetasList'
import { PageLayout } from '@/components/ui/page-layout'
import { PageHeader } from '@/components/ui/page-header'
import { Section } from '@/components/ui/section'

export default async function MetasPage() {
  const session = await auth()
  if (!session) redirect('/login')

  const userId = session.user.id

  const [goalsData, investmentTypes] = await Promise.all([
    getGoalsWithProgress(userId),
    getInvestmentTypesForGoals(userId),
  ])

  const investmentTypeOptions = investmentTypes.map((t) => ({ id: t.id, name: t.name }))

  return (
    <PageLayout>
      <div className="flex items-start justify-between gap-4">
        <PageHeader title="Metas" description="Acompanhe o progresso das suas metas financeiras." />
        <div className="hidden items-center gap-2 lg:flex">
          <GoalDialog
            mode="create"
            investmentTypes={investmentTypeOptions}
            triggerSize="md"
            triggerVariant="primary"
          />
        </div>
      </div>

      <Section
        title="Suas metas"
        action={
          <div className="lg:hidden">
            <GoalDialog mode="create" investmentTypes={investmentTypeOptions} />
          </div>
        }
      >
        <MetasList goals={goalsData} investmentTypeOptions={investmentTypeOptions} />
      </Section>
    </PageLayout>
  )
}
