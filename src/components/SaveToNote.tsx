import { useState } from 'react';
import { Check, Pin } from 'lucide-react';
import { toast } from 'sonner';
import { questionLocaleFromLanguage } from '@/lib/chat/pinQuestions';
import { getAuthHeaders } from '@/lib/utils/auth';
import { uploadKnowledgeFile } from '@/lib/knowledge/uploadFile';
import {
  dispatchKnowledgeTreeReload,
  noteBodyFromContent,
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
  const body = noteBodyFromContent(content);
  const zh =
    questionLocaleFromLanguage(
      typeof navigator !== 'undefined' ? navigator.language : undefined,
    ) === 'zh-Hant';
  if (!body) return null;

  return (
    <button
      type="button"
      className="message-footer-action"
      aria-label="Save to note"
      title="Save to note"
      disabled={saving}
      onClick={async () => {
        if (saving) return;
        setSaving(true);
        try {
          const title = noteTitleFromContent(body);
          const relativePath = noteRelativePath(title);
          const file = new File([body], relativePath.split('/').pop() || 'note.md', {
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
      {saved ? <Check size={15} /> : <Pin size={15} />}
      Save to note
    </button>
  );
}
