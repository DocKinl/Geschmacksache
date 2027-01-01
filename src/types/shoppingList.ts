/**
 * Planned data model for shared shopping lists (Einkaufslisten für Familien, WGs & Paare).
 * Prepared here so Rezeptfinder and RecipeDetail can cleanly feed missing ingredients later
 * without changing existing recipe structures.
 *
 * Security model (when Firestore rules are added in a later step):
 * - Use a /shoppingLists/{listId}/members/{userId} subcollection (never unbounded member arrays).
 * - Only verified members can read/update items in /shoppingLists/{listId}/items/{itemId}.
 */

export type ShoppingListRole = 'owner' | 'editor' | 'viewer';

export interface ShoppingListMember {
  userId: string;
  displayName: string;
  role: ShoppingListRole;
  joinedAt: string;
}

export interface ShoppingListItem {
  id: string;
  name: string;
  normalizedKey: string;
  amount: number;
  unit: string;
  note?: string;
  checked: boolean;
  sourceRecipeId?: string;
  sourceRecipeTitle?: string;
  addedByUserId: string;
  addedByDisplayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShoppingList {
  id: string;
  name: string;
  ownerId: string;
  inviteCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PendingShoppingIngredient {
  name: string;
  amount: number;
  unit: string;
  note?: string;
  sourceRecipeId?: string;
  sourceRecipeTitle?: string;
}
