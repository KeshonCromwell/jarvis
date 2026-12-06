import { ArrowUpRight, Utensils } from 'lucide-react'
import { useJarvis } from '../../store/useJarvis'
import type { MealSlot } from '../../types/jarvis'

const SLOTS: Array<{ slot: MealSlot; label: string }> = [
  { slot: 'Breakfast', label: 'Breakfast' },
  { slot: 'Lunch', label: 'Lunch' },
  { slot: 'Dinner', label: 'Dinner' },
  { slot: 'Snack', label: 'Snacks' },
  { slot: 'Drinks', label: 'Shakes & Drinks' },
  { slot: 'Meal Prep', label: 'Meal Prep' },
]

export default function NutritionRecipesWidget() {
  const { state, setActiveSection } = useJarvis()
  const allRecipes = state.meals.filter((m) => m.isPlanTemplate !== false)

  return (
    <article className="os-panel">
      <div className="os-panel-header">
        <div>
          <h2 className="os-panel-title">Recipe Book</h2>
          <p className="os-panel-subtitle">
            {allRecipes.length === 0
              ? 'Build repeatable meals & meal preps'
              : `${allRecipes.length} ${allRecipes.length === 1 ? 'recipe' : 'recipes'} saved`}
          </p>
        </div>
        <button
          type="button"
          className="os-icon-btn"
          onClick={() => setActiveSection('nutrition')}
          title="Open Nutrition Recipe Book"
          aria-label="Open Nutrition Recipe Book"
        >
          <ArrowUpRight size={15} />
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: '8px',
        }}
      >
        {SLOTS.map(({ slot, label }) => {
          const count =
            slot === 'Meal Prep'
              ? allRecipes.filter((m) => m.slot === 'Meal Prep' || m.isMealPrep).length
              : allRecipes.filter((m) => (m.slot ?? 'Snack') === slot).length
          return (
            <button
              key={slot}
              type="button"
              className="os-subcard"
              onClick={() => setActiveSection('nutrition')}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                padding: '10px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 550 }}>
                <Utensils size={12} style={{ color: 'var(--text-muted)' }} />
                {label}
              </span>
              <span className="tabular" style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {count}
              </span>
            </button>
          )
        })}
      </div>
    </article>
  )
}
