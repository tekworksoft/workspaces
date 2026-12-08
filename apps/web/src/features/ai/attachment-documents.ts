import { AI_DOCUMENTS_MAX, type AiDocument } from '@taskforge/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { extractText, isReadable } from '@/lib/extract-text';
import { supabase } from '@/lib/supabase';
import type { Attachment } from '../tasks/attachments-section';

/** Extracted text per attachment, kept for the session so files are read once. */
const cache = new Map<string, string | null>();

export function useReadableAttachments(taskId: string) {
  const list = useQuery({
    queryKey: ['attachments', taskId],
    queryFn: () => api<Attachment[]>(`/tasks/${taskId}/attachments`),
  });
  const readable = (list.data ?? [])
    .filter((a) => isReadable(a.fileName, a.mimeType, a.sizeBytes))
    .slice(0, AI_DOCUMENTS_MAX);
  return { readable, total: list.data?.length ?? 0 };
}

/**
 * Downloads the readable attachments with the user's own session (storage
 * policies decide access) and extracts their text. Files that fail are skipped
 * and reported by name.
 */
export async function collectDocuments(
  files: Attachment[],
): Promise<{ documents: AiDocument[]; failed: string[] }> {
  const documents: AiDocument[] = [];
  const failed: string[] = [];
  for (const file of files) {
    let text = cache.get(file.id);
    if (text === undefined) {
      try {
        const { data, error } = await supabase.storage
          .from('attachments')
          .download(file.storagePath);
        if (error) throw error;
        text = await extractText(data, file.fileName);
      } catch {
        text = null;
      }
      cache.set(file.id, text);
    }
    if (text) documents.push({ attachmentId: file.id, text });
    else failed.push(file.fileName);
  }
  return { documents, failed };
}
