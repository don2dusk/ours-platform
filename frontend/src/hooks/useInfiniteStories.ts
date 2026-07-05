import { useInfiniteQuery } from '@tanstack/react-query'
import { storiesApi, type StoryFilters } from '../api/stories'
import type { Story, PaginatedResponse } from '../types'

const PAGE_SIZE = 20

export function useInfiniteStories(filters: Omit<StoryFilters, 'page' | 'limit'>) {
  return useInfiniteQuery<PaginatedResponse<Story>, Error>({
    queryKey: ['stories', filters],
    queryFn: ({ pageParam }) =>
      storiesApi.list({ ...filters, page: pageParam as number, limit: PAGE_SIZE }).then(r => r.data),
    initialPageParam: 1,
    getNextPageParam: page => page.hasMore ? page.page + 1 : undefined,
  })
}
