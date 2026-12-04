
import { useEffect, useState } from 'react';
import {
  BookOpen,
  Plus,
  Trash2,
  Pencil,
  Save,
  X,
  Loader2,
  ChefHat,
  Search,
  Package,
  RefreshCw,
} from 'lucide-react';
import { supabase } from './supabase';

type Product = {
  id: string;
  name: string;
  sku: string | null;
  is_active: boolean;
};

type Ingredient = {
  id: string;
  ingredient_name: string;
  category: string | null;
  unit: string;
  stock: number;
  is_active: boolean;
};

type RecipeItem = {
  id?: string;
  ingredient_id: string;
  quantity: number;
};

type Recipe = {
  id: string;
  product_id: string;
  recipe_name: string;
  serving_quantity: number;
  instructions: string | null;
  is_active: boolean;
  items: RecipeItem[];
};

type Props = {
  organizationId: string;
};

export default function RecipeManagement({ organizationId }: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);

  const [selectedProduct, setSelectedProduct] = useState('');
  const [recipeName, setRecipeName] = useState('');
  const [servingQuantity, setServingQuantity] = useState('1');
  const [instructions, setInstructions] = useState('');
  const [recipeItems, setRecipeItems] = useState<RecipeItem[]>([
    { ingredient_id: '', quantity: 1 },
  ]);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // =====================================
  // LOAD PRODUCTS, INGREDIENTS AND RECIPES
  // =====================================

  async function loadData() {
    setLoading(true);
    setErrorMessage('');

    try {
      const [
        productsResult,
        ingredientsResult,
        recipesResult,
        itemsResult,
      ] = await Promise.all([
        supabase
          .from('products')
          .select('id, name, sku, is_active')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .order('name'),

        supabase
          .from('ingredients')
          .select(
            'id, ingredient_name, category, unit, stock, is_active'
          )
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .order('ingredient_name'),

        supabase
          .from('product_recipes')
          .select(
            'id, product_id, recipe_name, serving_quantity, instructions, is_active'
          )
          .eq('organization_id', organizationId)
          .order('created_at', { ascending: false }),

        supabase
          .from('product_recipe_items')
          .select('id, recipe_id, ingredient_id, quantity')
          .eq('organization_id', organizationId),
      ]);

      if (productsResult.error) throw productsResult.error;
      if (ingredientsResult.error) throw ingredientsResult.error;
      if (recipesResult.error) throw recipesResult.error;
      if (itemsResult.error) throw itemsResult.error;

      setProducts((productsResult.data ?? []) as Product[]);
      setIngredients((ingredientsResult.data ?? []) as Ingredient[]);

      const loadedRecipes: Recipe[] = (recipesResult.data ?? []).map(
        (recipe: any) => ({
          ...recipe,
          items: (itemsResult.data ?? [])
            .filter((item: any) => item.recipe_id === recipe.id)
            .map((item: any) => ({
              id: item.id,
              ingredient_id: item.ingredient_id,
              quantity: Number(item.quantity),
            })),
        })
      );

      setRecipes(loadedRecipes);
    } catch (error: any) {
      console.error('Recipe loading error:', error);
      setErrorMessage(error.message || 'Unable to load recipe data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (organizationId) {
      void loadData();
    }
  }, [organizationId]);

  // =====================================
  // RESET FORM
  // =====================================

  function resetForm() {
    setSelectedProduct('');
    setRecipeName('');
    setServingQuantity('1');
    setInstructions('');
    setRecipeItems([{ ingredient_id: '', quantity: 1 }]);
    setEditingId(null);
    setErrorMessage('');
    setSuccessMessage('');
  }

  // =====================================
  // SELECT PRODUCT
  // =====================================

  function handleProductChange(productId: string) {
    setSelectedProduct(productId);
    setErrorMessage('');
    setSuccessMessage('');

    const product = products.find((item) => item.id === productId);

    if (!product) {
      setRecipeName('');
      return;
    }

    const existingRecipe = recipes.find(
      (recipe) => recipe.product_id === productId
    );

    if (existingRecipe) {
      setEditingId(existingRecipe.id);
      setRecipeName(existingRecipe.recipe_name);
      setServingQuantity(String(existingRecipe.serving_quantity));
      setInstructions(existingRecipe.instructions || '');

      setRecipeItems(
        existingRecipe.items.length > 0
          ? existingRecipe.items.map((item) => ({
              ingredient_id: item.ingredient_id,
              quantity: item.quantity,
            }))
          : [{ ingredient_id: '', quantity: 1 }]
      );
    } else {
      setEditingId(null);
      setRecipeName(product.name);
      setServingQuantity('1');
      setInstructions('');
      setRecipeItems([{ ingredient_id: '', quantity: 1 }]);
    }
  }

  // =====================================
  // INGREDIENT ROWS
  // =====================================

  function addIngredientRow() {
    setRecipeItems((current) => [
      ...current,
      { ingredient_id: '', quantity: 1 },
    ]);
  }

  function updateIngredientRow(
    index: number,
    field: 'ingredient_id' | 'quantity',
    value: string | number
  ) {
    setRecipeItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? {
              ...item,
              [field]: value,
            }
          : item
      )
    );
  }

  function removeIngredientRow(index: number) {
    setRecipeItems((current) =>
      current.filter((_, itemIndex) => itemIndex !== index)
    );
  }

  // =====================================
  // SAVE RECIPE
  // =====================================

  async function handleSaveRecipe(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setErrorMessage('');
    setSuccessMessage('');

    if (!selectedProduct) {
      setErrorMessage('Please select a product.');
      return;
    }

    if (!recipeName.trim()) {
      setErrorMessage('Please enter a recipe name.');
      return;
    }

    const servingValue = Number(servingQuantity);

    if (!Number.isFinite(servingValue) || servingValue <= 0) {
      setErrorMessage('Please enter a valid serving quantity.');
      return;
    }

    if (recipeItems.length === 0) {
      setErrorMessage('Please add at least one ingredient.');
      return;
    }

    const validItems = recipeItems.filter(
      (item) => item.ingredient_id && Number(item.quantity) > 0
    );

    if (validItems.length !== recipeItems.length) {
      setErrorMessage(
        'Please select an ingredient and enter a valid quantity for every row.'
      );
      return;
    }

    const ingredientIds = validItems.map((item) => item.ingredient_id);

    if (new Set(ingredientIds).size !== ingredientIds.length) {
      setErrorMessage('An ingredient can only be added once per recipe.');
      return;
    }

    setSaving(true);

    try {
      // Save recipe header
      const { data: savedRecipe, error: recipeError } = await supabase
        .from('product_recipes')
        .upsert(
          {
            organization_id: organizationId,
            product_id: selectedProduct,
            recipe_name: recipeName.trim(),
            serving_quantity: servingValue,
            instructions: instructions.trim() || null,
            is_active: true,
            updated_at: new Date().toISOString(),
          },
          {
            onConflict: 'organization_id,product_id',
          }
        )
        .select('id')
        .single();

      if (recipeError) throw recipeError;

      // Replace the recipe ingredient list
      const { error: deleteError } = await supabase
        .from('product_recipe_items')
        .delete()
        .eq('recipe_id', savedRecipe.id)
        .eq('organization_id', organizationId);

      if (deleteError) throw deleteError;

      const itemsToInsert = validItems.map((item) => ({
        organization_id: organizationId,
        recipe_id: savedRecipe.id,
        ingredient_id: item.ingredient_id,
        quantity: Number(item.quantity),
      }));

      const { error: insertError } = await supabase
        .from('product_recipe_items')
        .insert(itemsToInsert);

      if (insertError) throw insertError;

      setSuccessMessage('Recipe saved successfully!');
      await loadData();
      resetForm();
      setSuccessMessage('Recipe saved successfully!');
    } catch (error: any) {
      console.error('Recipe saving error:', error);
      setErrorMessage(error.message || 'Unable to save recipe.');
    } finally {
      setSaving(false);
    }
  }

  // =====================================
  // EDIT RECIPE
  // =====================================

  function handleEditRecipe(recipe: Recipe) {
    setSelectedProduct(recipe.product_id);
    setRecipeName(recipe.recipe_name);
    setServingQuantity(String(recipe.serving_quantity));
    setInstructions(recipe.instructions || '');
    setEditingId(recipe.id);

    setRecipeItems(
      recipe.items.length > 0
        ? recipe.items.map((item) => ({
            ingredient_id: item.ingredient_id,
            quantity: item.quantity,
          }))
        : [{ ingredient_id: '', quantity: 1 }]
    );

    setErrorMessage('');
    setSuccessMessage('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // =====================================
  // DELETE RECIPE
  // =====================================

  async function handleDeleteRecipe(recipe: Recipe) {
    const confirmed = window.confirm(
      `Delete the recipe "${recipe.recipe_name}"?`
    );

    if (!confirmed) return;

    setDeletingId(recipe.id);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const { error } = await supabase
        .from('product_recipes')
        .delete()
        .eq('id', recipe.id)
        .eq('organization_id', organizationId);

      if (error) throw error;

      if (editingId === recipe.id) {
        resetForm();
      }

      await loadData();
      setSuccessMessage('Recipe deleted successfully.');
    } catch (error: any) {
      console.error('Recipe deletion error:', error);
      setErrorMessage(error.message || 'Unable to delete recipe.');
    } finally {
      setDeletingId(null);
    }
  }

  // =====================================
  // SEARCH
  // =====================================

  const filteredRecipes = recipes.filter((recipe) => {
    const product = products.find(
      (item) => item.id === recipe.product_id
    );

    const searchText =
      `${recipe.recipe_name} ${product?.name || ''} ${product?.sku || ''}`.toLowerCase();

    return searchText.includes(search.toLowerCase());
  });

  // =====================================
  // INGREDIENT NAME
  // =====================================

  function getIngredientName(ingredientId: string) {
    return (
      ingredients.find((item) => item.id === ingredientId)?.ingredient_name ||
      'Unknown ingredient'
    );
  }

  function getProductName(productId: string) {
    return (
      products.find((item) => item.id === productId)?.name ||
      'Product not found'
    );
  }

  // =====================================
  // LOADING SCREEN
  // =====================================

  if (loading) {
    return (
      <div className="flex min-h-[350px] items-center justify-center">
        <Loader2 className="animate-spin text-[#101D32]" size={32} />
        <span className="ml-3 text-sm text-slate-500">
          Loading recipe management...
        </span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#101D32] text-white">
              <BookOpen size={25} />
            </div>

            <div>
              <h1 className="text-2xl font-bold text-[#101D32]">
                Recipe Management
              </h1>
              <p className="text-sm text-slate-500">
                Manage ingredients and quantities for each product.
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadData()}
          className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* NOTIFICATIONS */}

      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      {/* RECIPE FORM */}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#101D32]">
              <ChefHat size={21} />
              {editingId ? 'Edit Recipe' : 'Create New Recipe'}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Select a product and add its ingredients.
            </p>
          </div>

          {editingId && (
            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
              Editing
            </span>
          )}
        </div>

        {products.length === 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            No active products found. Please add a product first in Products
            & Inventory.
          </div>
        ) : ingredients.length === 0 ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            No active ingredients found. Please add ingredients first in
            Ingredients Management.
          </div>
        ) : (
          <form onSubmit={handleSaveRecipe} className="space-y-6">
            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Select Product *
                </label>

                <select
                  required
                  value={selectedProduct}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-[#8795A8] focus:ring-2 focus:ring-slate-100"
                >
                  <option value="">Choose a product</option>

                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                      {product.sku ? ` (${product.sku})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Recipe Name *
                </label>

                <input
                  required
                  value={recipeName}
                  onChange={(e) => setRecipeName(e.target.value)}
                  placeholder="Example: Classic Burger"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-[#8795A8]"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Serving Quantity *
                </label>

                <input
                  type="number"
                  min="0.001"
                  step="0.001"
                  required
                  value={servingQuantity}
                  onChange={(e) => setServingQuantity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-[#8795A8]"
                />

                <p className="mt-1 text-xs text-slate-400">
                  Usually 1 serving per product sold.
                </p>
              </div>

              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-700">
                  Preparation Instructions
                </label>

                <input
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Optional preparation notes"
                  className="w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-[#8795A8]"
                />
              </div>
            </div>

            {/* INGREDIENTS */}

            <div className="border-t border-slate-200 pt-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-[#101D32]">
                    Recipe Ingredients
                  </h3>
                  <p className="text-xs text-slate-500">
                    Enter the amount of each ingredient needed for the
                    serving quantity above.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={addIngredientRow}
                  className="flex items-center gap-2 rounded-lg bg-[#101D32] px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
                >
                  <Plus size={16} />
                  Add Ingredient
                </button>
              </div>

              <div className="space-y-3">
                {recipeItems.map((item, index) => {
                  const selectedIngredient = ingredients.find(
                    (ingredient) =>
                      ingredient.id === item.ingredient_id
                  );

                  return (
                    <div
                      key={index}
                      className="grid items-end gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:grid-cols-[2fr_1fr_auto]"
                    >
                      <div>
                        <label className="mb-2 block text-xs font-semibold text-slate-600">
                          Ingredient
                        </label>

                        <select
                          required
                          value={item.ingredient_id}
                          onChange={(e) =>
                            updateIngredientRow(
                              index,
                              'ingredient_id',
                              e.target.value
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-[#8795A8]"
                        >
                          <option value="">Select ingredient</option>

                          {ingredients.map((ingredient) => (
                            <option
                              key={ingredient.id}
                              value={ingredient.id}
                            >
                              {ingredient.ingredient_name}
                              {ingredient.category
                                ? ` - ${ingredient.category}`
                                : ''}
                            </option>
                          ))}
                        </select>

                        {selectedIngredient && (
                          <p className="mt-1 text-xs text-slate-500">
                            Available stock:{' '}
                            {Number(selectedIngredient.stock).toLocaleString(
                              'en-PH'
                            )}{' '}
                            {selectedIngredient.unit}
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="mb-2 block text-xs font-semibold text-slate-600">
                          Quantity per Recipe
                        </label>

                        <div className="flex overflow-hidden rounded-lg border border-slate-300 bg-white">
                          <input
                            type="number"
                            min="0.001"
                            step="0.001"
                            required
                            value={item.quantity}
                            onChange={(e) =>
                              updateIngredientRow(
                                index,
                                'quantity',
                                Number(e.target.value)
                              )
                            }
                            className="w-full min-w-0 px-3 py-2.5 text-sm outline-none"
                          />

                          <span className="flex items-center bg-slate-100 px-3 text-xs font-semibold text-slate-600">
                            {selectedIngredient?.unit || 'Unit'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeIngredientRow(index)}
                        disabled={recipeItems.length === 1}
                        className="flex h-10 items-center justify-center rounded-lg border border-red-200 bg-white px-3 text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"
                        title="Remove ingredient"
                      >
                        <Trash2 size={17} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* FORM BUTTONS */}

            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-200 pt-5">
              <button
                type="button"
                onClick={resetForm}
                className="flex items-center gap-2 rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
              >
                <X size={16} />
                Clear
              </button>

              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-lg bg-[#101D32] px-6 py-3 text-sm font-semibold text-white hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Save size={17} />
                )}

                {saving
                  ? 'Saving Recipe...'
                  : editingId
                    ? 'Update Recipe'
                    : 'Save Recipe'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* RECIPE LIST */}

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-[#101D32]">
              <Package size={20} />
              Saved Recipes
            </h2>

            <p className="text-sm text-slate-500">
              Products with configured recipes.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              size={17}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search recipes..."
              className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#8795A8]"
            />
          </div>
        </div>

        {filteredRecipes.length === 0 ? (
          <div className="py-12 text-center">
            <ChefHat size={40} className="mx-auto mb-3 text-slate-300" />

            <p className="font-semibold text-slate-600">
              No recipes found.
            </p>

            <p className="mt-1 text-sm text-slate-400">
              Create your first product recipe above.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredRecipes.map((recipe) => (
              <div
                key={recipe.id}
                className="rounded-lg border border-slate-200 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-[#101D32]">
                      {recipe.recipe_name}
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      Product: {getProductName(recipe.product_id)}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Serving quantity: {recipe.serving_quantity}
                    </p>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleEditRecipe(recipe)}
                      className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      <Pencil size={14} />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDeleteRecipe(recipe)}
                      disabled={deletingId === recipe.id}
                      className="flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                    >
                      {deletingId === recipe.id ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <Trash2 size={14} />
                      )}
                      Delete
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {recipe.items.map((item, index) => {
                    const ingredient = ingredients.find(
                      (entry) => entry.id === item.ingredient_id
                    );

                    return (
                      <span
                        key={item.id || index}
                        className="rounded-full bg-slate-100 px-3 py-1.5 text-xs text-slate-700"
                      >
                        {getIngredientName(item.ingredient_id)}: {item.quantity}{' '}
                        {ingredient?.unit || ''}
                      </span>
                    );
                  })}
                </div>

                {recipe.instructions && (
                  <p className="mt-3 text-xs text-slate-500">
                    Instructions: {recipe.instructions}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="text-center text-xs text-slate-400">
        TwinTech Digital · Recipe Management
      </p>
    </div>
  );
}
