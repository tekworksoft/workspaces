import { Inject, Injectable } from '@nestjs/common';
import type { RegisterAttachmentInput } from '@taskforge/shared';
import type { AuthUser } from '../auth/auth-user.js';
import { DatabaseService } from '../db/database.service.js';
import { withPgErrors } from '../db/pg-errors.js';
import { many, single } from '../db/query.js';

const COLUMNS = `a.id, a.task_id as "taskId", a.storage_path as "storagePath", a.file_name as "fileName",
  a.mime_type as "mimeType", a.size_bytes::float as "sizeBytes", a.uploaded_by as "uploadedBy",
  p.display_name as "uploaderName", a.created_at as "createdAt"`;

/**
 * Attachment metadata. The file itself goes straight from the browser to
 * Supabase Storage under the user's session; registration then verifies the
 * object, its real size and the plan's storage limit in the database.
 */
@Injectable()
export class AttachmentsService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async list(user: AuthUser, taskId: string) {
    return this.db.asUser(user, (db) =>
      many(
        db,
        `select ${COLUMNS} from public.attachments a left join public.profiles p on p.id = a.uploaded_by
          where a.task_id = $1 order by a.created_at desc`,
        [taskId],
      ),
    );
  }

  async register(user: AuthUser, taskId: string, input: RegisterAttachmentInput) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{ id: string }>(
          db,
          'select app.register_attachment($1, $2, $3, $4, $5) as id',
          [taskId, input.path, input.fileName, input.mimeType, input.sizeBytes],
        );
        return single(
          db,
          `select ${COLUMNS} from public.attachments a left join public.profiles p on p.id = a.uploaded_by
            where a.id = $1`,
          [row.id],
        );
      }),
    );
  }

  /** Returns the storage path so the client can delete the object itself. */
  async remove(user: AuthUser, attachmentId: string) {
    return withPgErrors(
      this.db.asUser(user, async (db) => {
        const row = await single<{ path: string }>(db, 'select app.remove_attachment($1) as path', [
          attachmentId,
        ]);
        return { storagePath: row.path };
      }),
    );
  }
}
