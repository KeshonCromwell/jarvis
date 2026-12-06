import { useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChefHat,
  Copy,
  ListChecks,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  Utensils,
} from 'lucide-react'
import ActionMenu from '../components/ActionMenu'
import NumberInput from '../components/NumberInput'
import { useJarvis } from '../store/useJarvis'
import type { MealEntry, MealSlot } from '../types/jarvis'
import {
  countWords,
  handleStickyListKeyDown,
  insertDocSnippet,
  toggleStickyListMode,
  type StickyListMode,
} from '../utils/docEditor'

interface MealCategoryMeta {
  slot: MealSlot
  label: string
  eyebrow: string
  description: string
}

const MEAL_CATEGORIES: MealCategoryMeta[] = [
  {
    slot: 'Breakfast',
    label: 'Breakfast',
    eyebrow: 'MORNING FUEL',
    description: 'Morning plates, eggs, oats & quick high-protein starts',
  },
  {
    slot: 'Lunch',
    label: 'Lunch',
    eyebrow: 'MIDDAY MEALS',
    description: 'Bowls, wraps, chicken & rice plates, and workday fuel',
  },
  {
    slot: 'Dinner',
    label: 'Dinner',
    eyebrow: 'EVENING PLATES',
    description: 'Main dishes, steak & salmon plates, and recovery dinners',
  },
  {
    slot: 'Snack',
    label: 'Snacks',
    eyebrow: 'BETWEEN MEALS',
    description: 'Quick bites, yogurt bowls & grab-and-go protein options',
  },
  {
    slot: 'Drinks',
    label: 'Shakes & Drinks',
    eyebrow: 'LIQUID FUEL',
    description: 'Protein shakes, smoothies, coffee & hydration mixes',
  },
  {
    slot: 'Meal Prep',
    label: 'Meal Prep',
    eyebrow: 'BATCH COOKING',
    description: 'Multi-serving recipes, container portions & storage notes',
  },
]

const RECIPE_STARTER_TEMPLATE = `## Ingredients
• 

## Cooking Steps
1. 

## Meal Prep & Portions
• Servings: 
• Storage: `

function getRecipesForCategory(meals: MealEntry[], slot: MealSlot): MealEntry[] {
  const recipes = meals.filter((m) => m.isPlanTemplate !== false)
  if (slot === 'Meal Prep') {
    return recipes.filter((m) => m.slot === 'Meal Prep' || m.isMealPrep)
  }
  return recipes.filter((m) => (m.slot ?? 'Snack') === slot)
}

export default function NutritionPage() {
  const { state, addMeal, updateMeal, deleteMeal } = useJarvis()

  const [openCategory, setOpenCategory] = useState<MealSlot | null>(null)
  const [activeRecipeId, setActiveRecipeId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [listMode, setListMode] = useState<StickyListMode>(null)
  const recipeTextareaRef = useRef<HTMLTextAreaElement>(null)

  const currentCategory =
    MEAL_CATEGORIES.find((c) => c.slot === openCategory) ?? null

  function handleOpenCategory(slot: MealSlot) {
    const existing = getRecipesForCategory(state.meals, slot)
    setOpenCategory(slot)
    setActiveRecipeId(existing[0]?.id ?? null)
    setSearchQuery('')
    setListMode(null)
  }

  function handleBackToBook() {
    setOpenCategory(null)
    setActiveRecipeId(null)
    setSearchQuery('')
    setListMode(null)
  }

  function handleCreateRecipe(targetSlot: MealSlot) {
    const newId = addMeal({
      name: '',
      slot: targetSlot,
      calories: 0,
      protein: 0,
      carbs: 0,
      fats: 0,
      isPlanTemplate: true,
      isMealPrep: targetSlot === 'Meal Prep',
      recipeNotes: '',
    })
    setActiveRecipeId(newId)
    setListMode(null)
  }

  function handleDuplicateRecipe(recipe: MealEntry) {
    const newId = addMeal({
      name: `${recipe.name.trim() || 'Untitled Recipe'} (Copy)`,
      slot: recipe.slot ?? openCategory ?? 'Lunch',
      calories: recipe.calories,
      protein: recipe.protein,
      carbs: recipe.carbs,
      fats: recipe.fats,
      servings: recipe.servings,
      prepTime: recipe.prepTime,
      isMealPrep: recipe.isMealPrep,
      isPlanTemplate: true,
      recipeNotes: recipe.recipeNotes ?? recipe.ingredients ?? '',
    })
    setActiveRecipeId(newId)
  }

  // ============================================================================
  // OPENED CATEGORY RECIPE BOOK WORKSPACE
  // ============================================================================
  if (currentCategory) {
    const categoryRecipes = getRecipesForCategory(state.meals, currentCategory.slot)
    const filteredRecipes = searchQuery.trim()
      ? categoryRecipes.filter((r) => {
          const q = searchQuery.trim().toLowerCase()
          return (
            r.name.toLowerCase().includes(q) ||
            (r.recipeNotes ?? '').toLowerCase().includes(q)
          )
        })
      : categoryRecipes

    const selectedRecipe =
      categoryRecipes.find((r) => r.id === activeRecipeId) ??
      categoryRecipes[0] ??
      null

    const recipeBody =
      selectedRecipe?.recipeNotes ??
      (selectedRecipe?.ingredients ? `Ingredients: ${selectedRecipe.ingredients}` : '')

    return (
      <section className="health-workspace">
        <div className="page-header">
          <div>
            <button
              type="button"
              className="os-btn os-btn-ghost"
              style={{ padding: '4px 10px 4px 6px', marginBottom: '10px', fontSize: '12px' }}
              onClick={handleBackToBook}
            >
              <ArrowLeft size={14} />
              All Meal Categories
            </button>
            <div className="page-header-eyebrow">
              NUTRITION · RECIPE BOOK · {currentCategory.eyebrow}
            </div>
            <h1>{currentCategory.label}</h1>
            <p>
              {categoryRecipes.length === 0
                ? currentCategory.description
                : `${categoryRecipes.length} ${categoryRecipes.length === 1 ? 'recipe' : 'recipes'} saved`}
            </p>
          </div>

          <button
            type="button"
            className="os-btn os-btn-primary"
            style={{ alignSelf: 'flex-end' }}
            onClick={() => handleCreateRecipe(currentCategory.slot)}
          >
            <Plus size={14} />
            New Recipe
          </button>
        </div>

        <div className="notion-workspace">
          {/* Left Rail: Recipes in this category */}
          <aside className="notion-pages-rail">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingBottom: '8px',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10px',
                  letterSpacing: '0.08em',
                  color: 'var(--text-muted)',
                }}
              >
                {currentCategory.label.toUpperCase()} RECIPES
              </span>
              <button
                type="button"
                className="mini-ctrl-btn active"
                onClick={() => handleCreateRecipe(currentCategory.slot)}
                title="Create new recipe"
              >
                <Plus size={12} />
                New
              </button>
            </div>

            {categoryRecipes.length > 0 && (
              <div
                style={{
                  position: 'relative',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Search
                  size={13}
                  style={{
                    position: 'absolute',
                    left: '9px',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search recipes..."
                  aria-label="Search recipes"
                  style={{
                    width: '100%',
                    height: '31px',
                    padding: '0 9px 0 28px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    outline: 'none',
                  }}
                />
              </div>
            )}

            {categoryRecipes.length === 0 ? (
              <div
                style={{
                  fontSize: '12px',
                  color: 'var(--text-muted)',
                  padding: '8px 4px',
                  lineHeight: 1.5,
                }}
              >
                No recipes in {currentCategory.label} yet. Click <strong>New</strong> to start building.
              </div>
            ) : filteredRecipes.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '8px 4px' }}>
                No matching recipes.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', overflowY: 'auto' }}>
                {filteredRecipes.map((recipe) => {
                  const isSelected = selectedRecipe?.id === recipe.id
                  const hasMacros = recipe.calories > 0 || recipe.protein > 0
                  return (
                    <button
                      key={recipe.id}
                      type="button"
                      className={`notion-page-item ${isSelected ? 'active' : ''}`}
                      onClick={() => setActiveRecipeId(recipe.id)}
                      style={{ flexDirection: 'column', alignItems: 'stretch', gap: '3px' }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                        <Utensils size={13} style={{ flexShrink: 0, opacity: 0.75 }} />
                        <span className="notion-page-item-title">
                          {recipe.name.trim() || 'Untitled Recipe'}
                        </span>
                      </div>
                      {(recipe.isMealPrep || hasMacros || recipe.servings) && (
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            paddingLeft: '20px',
                            fontSize: '10.5px',
                            color: 'var(--text-muted)',
                            flexWrap: 'wrap',
                          }}
                        >
                          {recipe.isMealPrep && (
                            <span
                              style={{
                                fontFamily: 'var(--font-mono)',
                                fontSize: '9px',
                                color: 'var(--accent-bright)',
                              }}
                            >
                              PREP
                            </span>
                          )}
                          {recipe.servings ? <span>{recipe.servings} serv</span> : null}
                          {hasMacros ? (
                            <span className="tabular">
                              {recipe.calories} kcal · {recipe.protein}g P
                            </span>
                          ) : null}
                        </div>
                      )}
                    </button>
                  )
                })}
              </div>
            )}
          </aside>

          {/* Right Canvas: Recipe Note Space */}
          <div className="notion-doc-canvas">
            {!selectedRecipe ? (
              <div
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  textAlign: 'center',
                  gap: '12px',
                  padding: '40px 20px',
                }}
              >
                <span className="os-icon-tile" style={{ width: '44px', height: '44px' }}>
                  <BookOpen size={20} />
                </span>
                <div>
                  <h2 className="os-panel-title">{currentCategory.label} Recipe Book</h2>
                  <p
                    className="os-panel-subtitle"
                    style={{ maxWidth: '420px', margin: '6px auto 0' }}
                  >
                    Build your own {currentCategory.label.toLowerCase()} recipes with ingredients,
                    prep instructions, portions, and optional macros.
                  </p>
                </div>
                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  onClick={() => handleCreateRecipe(currentCategory.slot)}
                >
                  <Plus size={14} />
                  Create First Recipe
                </button>
              </div>
            ) : (
              <>
                <div className="notion-toolbar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="mini-ctrl-btn"
                      onClick={() =>
                        insertDocSnippet(
                          recipeBody,
                          '## ',
                          (next) => updateMeal(selectedRecipe.id, { recipeNotes: next }),
                          recipeTextareaRef.current
                        )
                      }
                    >
                      + Heading
                    </button>
                    <button
                      type="button"
                      className={`mini-ctrl-btn ${listMode === 'bullet' ? 'active' : ''}`}
                      onClick={() =>
                        toggleStickyListMode(
                          'bullet',
                          listMode,
                          setListMode,
                          recipeBody,
                          (next) => updateMeal(selectedRecipe.id, { recipeNotes: next }),
                          recipeTextareaRef.current
                        )
                      }
                      title="Toggle continuous bullet list"
                    >
                      • Ingredients
                    </button>
                    <button
                      type="button"
                      className={`mini-ctrl-btn ${listMode === 'checklist' ? 'active' : ''}`}
                      onClick={() =>
                        toggleStickyListMode(
                          'checklist',
                          listMode,
                          setListMode,
                          recipeBody,
                          (next) => updateMeal(selectedRecipe.id, { recipeNotes: next }),
                          recipeTextareaRef.current
                        )
                      }
                      title="Toggle continuous checklist"
                    >
                      <ListChecks size={11} />
                      Checklist
                    </button>
                    <button
                      type="button"
                      className="mini-ctrl-btn"
                      onClick={() =>
                        insertDocSnippet(
                          recipeBody,
                          RECIPE_STARTER_TEMPLATE,
                          (next) => updateMeal(selectedRecipe.id, { recipeNotes: next }),
                          recipeTextareaRef.current
                        )
                      }
                      title="Insert recipe & meal-prep structure"
                    >
                      <ChefHat size={11} />
                      Recipe Template
                    </button>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className={`mini-ctrl-btn ${selectedRecipe.isMealPrep ? 'active' : ''}`}
                      onClick={() =>
                        updateMeal(selectedRecipe.id, {
                          isMealPrep: !selectedRecipe.isMealPrep,
                        })
                      }
                      title="Mark recipe for Meal Prep tracking"
                    >
                      <PackageCheck size={11} />
                      {selectedRecipe.isMealPrep ? 'Meal Prep ✓' : 'Mark Meal Prep'}
                    </button>

                    <span
                      className="tabular"
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: '10.5px',
                        color: 'var(--text-muted)',
                      }}
                    >
                      {countWords(recipeBody)} words
                    </span>

                    <ActionMenu
                      ariaLabel="Recipe actions"
                      items={[
                        {
                          label: 'New recipe',
                          icon: <Plus size={13} />,
                          onClick: () => handleCreateRecipe(currentCategory.slot),
                        },
                        {
                          label: 'Duplicate recipe',
                          icon: <Copy size={13} />,
                          onClick: () => handleDuplicateRecipe(selectedRecipe),
                        },
                        {
                          label: 'Delete recipe',
                          icon: <Trash2 size={13} />,
                          danger: true,
                          onClick: () => {
                            deleteMeal(selectedRecipe.id)
                            setActiveRecipeId(null)
                          },
                        },
                      ]}
                    />
                  </div>
                </div>

                <input
                  className="notion-title-input"
                  value={selectedRecipe.name}
                  onChange={(e) => updateMeal(selectedRecipe.id, { name: e.target.value })}
                  placeholder="Untitled Recipe"
                />

                {/* Optional quick prep & macro tracking strip */}
                <div className="recipe-meta-strip">
                  <div className="recipe-meta-field">
                    <label htmlFor="recipe-servings">Servings</label>
                    <NumberInput
                      id="recipe-servings"
                      ariaLabel="Servings"
                      min={1}
                      step="1"
                      placeholder="e.g. 4"
                      value={selectedRecipe.servings ?? ''}
                      onValueChange={(val) =>
                        updateMeal(selectedRecipe.id, {
                          servings: val ? Math.max(1, Number(val) || 1) : undefined,
                        })
                      }
                      inputStyle={{ height: '30px', padding: '0 22px 0 8px', fontSize: '12px' }}
                    />
                  </div>
                  <div className="recipe-meta-field">
                    <label htmlFor="recipe-prep-time">Prep Time</label>
                    <input
                      id="recipe-prep-time"
                      className="recipe-meta-text-input"
                      value={selectedRecipe.prepTime ?? ''}
                      onChange={(e) =>
                        updateMeal(selectedRecipe.id, { prepTime: e.target.value })
                      }
                      placeholder="e.g. 20 min"
                    />
                  </div>
                  <div className="recipe-meta-field">
                    <label htmlFor="recipe-calories">Calories</label>
                    <NumberInput
                      id="recipe-calories"
                      ariaLabel="Calories"
                      min={0}
                      step="10"
                      placeholder="kcal"
                      value={selectedRecipe.calories || ''}
                      onValueChange={(val) =>
                        updateMeal(selectedRecipe.id, {
                          calories: Math.max(0, Number(val) || 0),
                        })
                      }
                      inputStyle={{ height: '30px', padding: '0 22px 0 8px', fontSize: '12px' }}
                    />
                  </div>
                  <div className="recipe-meta-field">
                    <label htmlFor="recipe-protein">Protein (g)</label>
                    <NumberInput
                      id="recipe-protein"
                      ariaLabel="Protein grams"
                      min={0}
                      step="1"
                      placeholder="g"
                      value={selectedRecipe.protein || ''}
                      onValueChange={(val) =>
                        updateMeal(selectedRecipe.id, {
                          protein: Math.max(0, Number(val) || 0),
                        })
                      }
                      inputStyle={{ height: '30px', padding: '0 22px 0 8px', fontSize: '12px' }}
                    />
                  </div>
                  <div className="recipe-meta-field">
                    <label htmlFor="recipe-carbs">Carbs (g)</label>
                    <NumberInput
                      id="recipe-carbs"
                      ariaLabel="Carbs grams"
                      min={0}
                      step="1"
                      placeholder="g"
                      value={selectedRecipe.carbs || ''}
                      onValueChange={(val) =>
                        updateMeal(selectedRecipe.id, {
                          carbs: Math.max(0, Number(val) || 0),
                        })
                      }
                      inputStyle={{ height: '30px', padding: '0 22px 0 8px', fontSize: '12px' }}
                    />
                  </div>
                  <div className="recipe-meta-field">
                    <label htmlFor="recipe-fats">Fats (g)</label>
                    <NumberInput
                      id="recipe-fats"
                      ariaLabel="Fats grams"
                      min={0}
                      step="1"
                      placeholder="g"
                      value={selectedRecipe.fats || ''}
                      onValueChange={(val) =>
                        updateMeal(selectedRecipe.id, {
                          fats: Math.max(0, Number(val) || 0),
                        })
                      }
                      inputStyle={{ height: '30px', padding: '0 22px 0 8px', fontSize: '12px' }}
                    />
                  </div>
                </div>

                <textarea
                  ref={recipeTextareaRef}
                  className="notion-body-textarea"
                  value={recipeBody}
                  onChange={(e) =>
                    updateMeal(selectedRecipe.id, { recipeNotes: e.target.value })
                  }
                  onKeyDown={(e) =>
                    handleStickyListKeyDown(e, listMode, recipeBody, (next) =>
                      updateMeal(selectedRecipe.id, { recipeNotes: next })
                    )
                  }
                  placeholder={`Write your ${currentCategory.label.toLowerCase()} recipe here — ingredients, measurements, cooking steps, or meal-prep notes...`}
                />
              </>
            )}
          </div>
        </div>
      </section>
    )
  }

  // ============================================================================
  // NUTRITION RECIPE BOOK DIRECTORY (CATEGORY SECTIONS)
  // ============================================================================
  return (
    <section className="health-workspace">
      <div className="page-header">
        <div>
          <div className="page-header-eyebrow">NUTRITION · RECIPE BOOK</div>
          <h1>Nutrition</h1>
          <p>
            Select a meal category to open its recipe book, build meals, and organize meal preps.
          </p>
        </div>
      </div>

      <div className="workspace-grid-3">
        {MEAL_CATEGORIES.map((category) => {
          const categoryRecipes = getRecipesForCategory(state.meals, category.slot)
          const prepCount = categoryRecipes.filter((r) => r.isMealPrep).length

          return (
            <article
              key={category.slot}
              className="os-panel project-card-btn"
              onClick={() => handleOpenCategory(category.slot)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  handleOpenCategory(category.slot)
                }
              }}
            >
              <div className="os-panel-header">
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: '10px',
                      color: 'var(--accent-bright)',
                      marginBottom: '4px',
                    }}
                  >
                    {category.eyebrow}
                  </div>
                  <h2 className="os-panel-title">{category.label}</h2>
                </div>
                <span className="os-icon-btn" aria-hidden="true">
                  <ArrowUpRight size={15} />
                </span>
              </div>

              <p
                style={{
                  margin: '0 0 16px',
                  fontSize: '12.5px',
                  color: 'var(--text-secondary)',
                  lineHeight: 1.5,
                }}
              >
                {category.description}
              </p>

              <div
                style={{
                  marginTop: 'auto',
                  paddingTop: '10px',
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '8px',
                }}
              >
                <span className="tabular" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  {categoryRecipes.length === 0
                    ? '0 recipes'
                    : `${categoryRecipes.length} ${categoryRecipes.length === 1 ? 'recipe' : 'recipes'}${
                        category.slot !== 'Meal Prep' && prepCount > 0
                          ? ` · ${prepCount} meal prep`
                          : ''
                      }`}
                </span>
                <span style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
                  Open book
                </span>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
