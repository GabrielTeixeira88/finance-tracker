import type {
  CategoryRule,
  CreateCategoryRuleInput,
  RuleMatchesQuery,
  UpdateCategoryRuleInput,
} from '@finance-tracker/core';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../api/api-context.tsx';
import { TRANSACTIONS_KEY } from '../transactions/queries.ts';

// How often a rule was applied, and what it would match, comes from the transactions.
const RULES_KEY = [...TRANSACTIONS_KEY, 'category-rules'] as const;

export function useCategoryRules() {
  const api = useApi();
  return useQuery({ queryKey: RULES_KEY, queryFn: () => api.categoryRules.list() });
}

/** What a rule being written would categorize. Waits while `query` is null. */
export function useRuleMatches(query: RuleMatchesQuery | null) {
  const api = useApi();
  return useQuery({
    queryKey: [...RULES_KEY, 'matches', query],
    queryFn: () => (query ? api.categoryRules.matches(query) : null),
    enabled: query !== null,
    placeholderData: keepPreviousData,
  });
}

/** A rule can categorize transactions as it is saved, so everything about them is refreshed. */
function useRefreshTransactions() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: TRANSACTIONS_KEY });
}

/** Changes `rule` when one is given; otherwise creates one. */
export function useSaveCategoryRule(rule?: CategoryRule) {
  const api = useApi();
  const refresh = useRefreshTransactions();
  return useMutation({
    mutationFn: (input: CreateCategoryRuleInput) =>
      rule ? api.categoryRules.update(rule.id, input) : api.categoryRules.create(input),
    onSuccess: refresh,
  });
}

export function useSetRuleActive() {
  const api = useApi();
  const refresh = useRefreshTransactions();
  return useMutation({
    mutationFn: ({ id, active }: { id: string } & Pick<UpdateCategoryRuleInput, 'active'>) =>
      api.categoryRules.update(id, { active }),
    onSuccess: refresh,
  });
}

export function useDeleteCategoryRule() {
  const api = useApi();
  const refresh = useRefreshTransactions();
  return useMutation({
    mutationFn: (id: string) => api.categoryRules.delete(id),
    onSuccess: refresh,
  });
}
