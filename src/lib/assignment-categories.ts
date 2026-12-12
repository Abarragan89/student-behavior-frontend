import { queryOptions } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from './api'
import { SHARED_STALE_MS } from './freshness'

// A teacher's categories of assignments ("Classwork", "Homework", "Quiz").
// Everyone starts with Classwork and Homework and can add, rename and delete
// their own. Deleting one only takes it off the list: assignments already in
// it keep it (and its name), and new ones can't go in it.
//
// Every assignment carries its category's id and name, so lists and reports
// don't need this list; the form and the filters do.

export type AssignmentCategory = {
  id: string
  name: string
}

/** The backend's limits. */
export const MAX_CATEGORY_NAME = 30
export const MAX_CATEGORIES = 20

/** The order categories show in everywhere: by name. */
export function byName(a: { name: string }, b: { name: string }) {
  return (
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
    a.name.localeCompare(b.name)
  )
}

export const categoriesQueryOptions = queryOptions({
  queryKey: ['assignment-categories'],
  queryFn: async () =>
    (
      await apiGet<{ categories: Array<AssignmentCategory> }>(
        '/assignment-categories',
      )
    ).categories.sort(byName),
  // Changed on other devices too (a co-teacher, the teacher's laptop).
  staleTime: SHARED_STALE_MS,
})

export function createCategory(name: string) {
  return apiPost<AssignmentCategory>('/assignment-categories', { name })
}

export function renameCategory(id: string, name: string) {
  return apiPatch<AssignmentCategory>(
    `/assignment-categories/${encodeURIComponent(id)}`,
    { name },
  )
}

export function deleteCategory(id: string) {
  return apiDelete(`/assignment-categories/${encodeURIComponent(id)}`)
}

/** Puts a new or renamed category in the cached list, in its place. */
export function cacheCategory(
  queryClient: QueryClient,
  category: AssignmentCategory,
) {
  queryClient.setQueryData(categoriesQueryOptions.queryKey, (old) =>
    old
      ? [...old.filter((c) => c.id !== category.id), category].sort(byName)
      : old,
  )
}

/**
 * After a rename: assignments carry their category's name, so lists and
 * student pages read theirs afresh (on screen now, or when next opened).
 */
export function refreshCategoryNames(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['assignments'] })
  void queryClient.invalidateQueries({ queryKey: ['student-assignments'] })
}

/** Takes a deleted category off the cached list. */
export function uncacheCategory(queryClient: QueryClient, id: string) {
  queryClient.setQueryData(categoriesQueryOptions.queryKey, (old) =>
    old?.filter((c) => c.id !== id),
  )
}

/** A category as a filter shows it: with how many of the list are in it. */
export type CategoryOption = AssignmentCategory & { count: number }

/**
 * The categories a list can be filtered by: every one in use (with 0 if
 * none of the list is in it), plus deleted ones the list still has. By
 * name. Without the teacher's list (still loading, or not allowed), only
 * those the list has.
 */
export function categoryOptions(
  categories: Array<AssignmentCategory> | undefined,
  items: Array<{ category_id: string; category: string }>,
): Array<CategoryOption> {
  const out = new Map<string, CategoryOption>()
  for (const c of categories ?? []) out.set(c.id, { ...c, count: 0 })
  for (const item of items) {
    const known = out.get(item.category_id)
    if (known) known.count++
    else {
      out.set(item.category_id, {
        id: item.category_id,
        name: item.category,
        count: 1,
      })
    }
  }
  return [...out.values()].sort(byName)
}

/** What to tell the teacher when a category change fails. */
export function categoryErrorMessage(error: unknown, name?: string) {
  if (error instanceof ApiError) {
    switch (error.reason) {
      case 'category_exists':
        return name
          ? `You already have a category called “${name.trim()}”.`
          : 'You already have a category with that name.'
      case 'too_many_categories':
        return `You can have up to ${MAX_CATEGORIES} categories. Delete one to add another.`
      case 'last_category':
        return 'Keep at least one category. Add another before deleting this one.'
    }
    if (error.status === 401) {
      return 'Your session has ended. Sign in again to change categories.'
    }
    if (error.status === 404) {
      return 'That category is gone. It may have been deleted on another device.'
    }
    if (error.status === 429) {
      return 'Too many changes for now. Wait a few minutes, then try again.'
    }
    return 'Couldn’t save the category. Please try again.'
  }
  // fetch() throws a TypeError when the server can't be reached.
  return 'Couldn’t reach the server. Check your connection and try again.'
}
