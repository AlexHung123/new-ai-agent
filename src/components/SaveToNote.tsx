import { useState } from 'react';
import { Check, NotebookPen } from 'lucide-react';
import { toast } from 'sonner';
import { questionLocaleFromLanguage } from '@/lib/chat/pinQuestions';
import { getAuthHeaders } from '@/lib/utils/auth';
import { uploadKnowledgeFile } from '@/lib/knowledge/uploadFile';
import {
  dispatchKnowledgeTreeReload,
  noteRelativePath,
  noteTitleFromContent,
} from '@/lib/knowledge/notes';

export default function SaveToNote({
  content,
}: {
  content: string;
}) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const text = content.trim();
  const zh =
    questionLocaleFromLanguage(
      typeof navigator !== 'undefined' ? navigator.language : undefined,
    ) === 'zh-Hant';
  const label = zh ? '儲存為筆記' : 'Save to note';
  if (!text) return null;

  return (
    <button
      type="button"
      className="save-to-note"
      aria-label={label}
      title={label}
      disabled={saving}
      onClick={async () => {
        if (saving) return;
        setSaving(true);
        try {
          const title = noteTitleFromContent(text);
          const relativePath = noteRelativePath(title);
          const file = new File([text], relativePath.split('/').pop() || 'note.md', {
            type: 'text/markdown',
          });
          const result = await uploadKnowledgeFile({
            url: '/itms/ai/api/knowledge/files',
            file,
            relativePath,
            library: 'private',
            headers: getAuthHeaders(),
          });
          if (!result.ok) {
            toast.error(
              typeof result.body.message === 'string'
                ? result.body.message
                : zh ? '無法儲存筆記。' : 'Could not save this note.',
            );
            return;
          }
          setSaved(true);
          dispatchKnowledgeTreeReload();
          toast.success(zh ? '已儲存到筆記' : 'Saved to notes');
        } catch {
          toast.error(zh ? '無法儲存筆記。' : 'Could not save this note.');
        } finally {
          setSaving(false);
        }
      }}
    >
      {saved ? <Check size={16} /> : <NotebookPen size={16} />}
    </button>
  );
}
