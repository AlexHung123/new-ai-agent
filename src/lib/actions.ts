import { Message } from '@/components/ChatWindow';
import { getAuthHeaders } from '@/lib/utils/auth';

export const getSuggestions = async (
  chatHistory: Message[],
  knowledgeFolder?: string,
  locale?: string,
) => {
  const res = await fetch(`/itms/ai/api/suggestions`, {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({
      chatHistory,
      knowledgeFolder,
      locale,
    }),
  });

  if (!res.ok) return [];
  const data = (await res.json().catch(() => null)) as
    | { suggestions?: unknown }
    | null;
  return Array.isArray(data?.suggestions)
    ? data.suggestions.filter((item): item is string => typeof item === 'string')
    : [];
};
