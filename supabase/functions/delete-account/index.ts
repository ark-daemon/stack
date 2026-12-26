// Supabase Edge Function: delete-account
// Authenticates the calling user strictly from their Bearer JWT, then wipes:
//   1. All Supabase Storage receipt objects owned by the user in `transaction-receipts`
//      (`personal/{userId}/*`, receipts attached to user's transactions, and `shared/{spaceId}/*`
//      for any shared spaces where the user is the sole remaining member).
//   2. Shared space memberships (transfers ownership if other members remain; deletes sole-member spaces).
//   3. All user-scoped Postgres rows (`push_subscriptions`, `reminder_preferences`,
//      `space_join_attempts`, `space_records`, `user_records`, `user_profiles`).
//   4. The Supabase Auth user via `auth.admin.deleteUser(userId)`.

import {createClient} from 'npm:@supabase/supabase-js@2';

const RECEIPTS_BUCKET = 'transaction-receipts';
const STORAGE_REMOVE_BATCH_SIZE = 100;

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

async function listAllObjectsUnderPrefix(
  admin: ReturnType<typeof createClient>,
  bucket: string,
  prefix: string
): Promise<string[]> {
  const paths: string[] = [];
  let offset = 0;
  const limit = 100;

  while (true) {
    const {data, error} = await admin.storage.from(bucket).list(prefix, {
      limit,
      offset,
      sortBy: {column: 'name', order: 'asc'},
    });
    if (error || !data || data.length === 0) break;

    for (const entry of data) {
      if (!entry.name) continue;
      const fullPath = `${prefix}/${entry.name}`;
      // Folders returned by Supabase Storage list have `id === null`
      if (entry.id === null) {
        const nested = await listAllObjectsUnderPrefix(admin, bucket, fullPath);
        paths.push(...nested);
      } else {
        paths.push(fullPath);
      }
    }

    if (data.length < limit) break;
    offset += limit;
  }

  return paths;
}

async function removeStoragePathsInBatches(
  admin: ReturnType<typeof createClient>,
  bucket: string,
  rawPaths: string[]
): Promise<number> {
  const uniquePaths = Array.from(new Set(rawPaths.map((p) => p.trim()).filter(Boolean)));
  if (uniquePaths.length === 0) return 0;

  let removedCount = 0;
  for (let i = 0; i < uniquePaths.length; i += STORAGE_REMOVE_BATCH_SIZE) {
    const batch = uniquePaths.slice(i, i + STORAGE_REMOVE_BATCH_SIZE);
    const {error} = await admin.storage.from(bucket).remove(batch);
    if (error) {
      throw new Error(`Storage cleanup failed: ${error.message}`);
    }
    removedCount += batch.length;
  }
  return removedCount;
}

interface ReceiptPathRow {
  receiptPath?: unknown;
}

interface SpaceRow {
  id: string;
  created_by: string;
  member_ids: string[] | null;
  member_names: Record<string, string> | null;
  member_roles: Record<string, string> | null;
}

function assertNoDbError(
  error: {message?: string} | null,
  context: string
): void {
  if (error) {
    throw new Error(`${context}: ${error.message || 'Unknown database error'}`);
  }
}

function collectSafeReceiptPaths(
  rows: ReceiptPathRow[] | null | undefined,
  target: string[],
  allowedPrefixes: string[]
): void {
  for (const row of rows ?? []) {
    const raw = row?.receiptPath;
    if (typeof raw !== 'string') continue;
    const path = raw.trim();
    if (!path || path.includes('..')) continue;
    if (allowedPrefixes.some((prefix) => path.startsWith(prefix))) {
      target.push(path);
    }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', {headers: CORS_HEADERS});
  }
  if (req.method !== 'POST') {
    return jsonResponse({ok: false, error: 'Method not allowed'}, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ok: false, error: 'Server configuration incomplete.'}, 500);
  }

  // 1. Strictly authenticate caller via verified Bearer JWT (never trust client body userId)
  const authHeader = req.headers.get('Authorization') ?? '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ok: false, error: 'Missing authorization token.'}, 401);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  const {data: userData, error: userErr} = await admin.auth.getUser(token);
  if (userErr || !userData?.user?.id) {
    return jsonResponse({ok: false, error: 'Invalid or expired session.'}, 401);
  }

  const userId = userData.user.id;

  try {
    const receiptPathsToDelete: string[] = [];

    // 2a. Parallel wave 1: list `personal/{userId}/*` Storage objects and run narrow
    //     projected `receiptPath` queries alongside shared-space membership lookup.
    //     Keeping narrow projected queries on `user_records` and `space_records` avoids
    //     missing moved/copied receipt paths while skipping full JSONB payloads and
    //     transactions without receipts.
    const [personalFiles, personalTxRes, authoredSpaceTxRes, memberSpacesRes] =
      await Promise.all([
        listAllObjectsUnderPrefix(admin, RECEIPTS_BUCKET, `personal/${userId}`),
        admin
          .from('user_records')
          .select('receiptPath:data->>receiptPath')
          .eq('owner_id', userId)
          .eq('collection', 'transactions')
          .not('data->>receiptPath', 'is', null),
        admin
          .from('space_records')
          .select('receiptPath:data->>receiptPath')
          .eq('owner_id', userId)
          .eq('collection', 'transactions')
          .not('data->>receiptPath', 'is', null),
        admin
          .from('spaces')
          .select('id, created_by, member_ids, member_names, member_roles')
          .contains('member_ids', [userId]),
      ]);

    assertNoDbError(personalTxRes.error, 'Failed to query personal transaction receipts');
    assertNoDbError(authoredSpaceTxRes.error, 'Failed to query shared transaction receipts');
    assertNoDbError(memberSpacesRes.error, 'Failed to query shared space memberships');

    // 2b. Partition shared spaces cleanly:
    //     - Sole member -> collect all `shared/{spaceId}/*` receipts & delete space
    //     - Other members remain -> remove user from member_ids / member_names / member_roles
    //       (transferring `created_by` if the deleting user was the creator)
    const memberSpaces = (memberSpacesRes.data ?? []) as SpaceRow[];
    const soleSpaceIds: string[] = [];
    const spaceLeaveUpdates: Array<{
      id: string;
      created_by: string;
      member_ids: string[];
      member_names: Record<string, string>;
      member_roles: Record<string, string>;
    }> = [];

    for (const sp of memberSpaces) {
      const memberIds = Array.isArray(sp.member_ids) ? sp.member_ids : [];
      const remaining = memberIds.filter((id) => id !== userId);

      if (remaining.length === 0) {
        soleSpaceIds.push(sp.id);
      } else {
        const nextNames: Record<string, string> = {...(sp.member_names ?? {})};
        const nextRoles: Record<string, string> = {...(sp.member_roles ?? {})};
        delete nextNames[userId];
        delete nextRoles[userId];
        const nextCreator = sp.created_by === userId ? remaining[0] : sp.created_by;
        if (nextCreator && !Object.values(nextRoles).includes('owner')) {
          nextRoles[nextCreator] = 'owner';
        }
        spaceLeaveUpdates.push({
          id: sp.id,
          created_by: nextCreator,
          member_ids: remaining,
          member_names: nextNames,
          member_roles: nextRoles,
        });
      }
    }

    // 2c. Parallel wave 2: list sole-space Storage prefixes, fetch any receiptPath
    //     references in sole spaces in one batched narrow query, and apply all
    //     multi-member space ownership transfers/departures. Every error aborts
    //     with HTTP 500 BEFORE any Storage/DB/Auth deletion occurs so `created_by`
    //     can never silently trigger ON DELETE CASCADE of partner shared spaces.
    const [soleSpaceFileLists, soleSpaceTxRes, spaceUpdateResults] =
      await Promise.all([
        Promise.all(
          soleSpaceIds.map((spaceId) =>
            listAllObjectsUnderPrefix(admin, RECEIPTS_BUCKET, `shared/${spaceId}`)
          )
        ),
        soleSpaceIds.length > 0
          ? admin
              .from('space_records')
              .select('receiptPath:data->>receiptPath')
              .in('space_id', soleSpaceIds)
              .eq('collection', 'transactions')
              .not('data->>receiptPath', 'is', null)
          : Promise.resolve({data: [] as ReceiptPathRow[], error: null}),
        Promise.all(
          spaceLeaveUpdates.map(async (update) => {
            const {error} = await admin
              .from('spaces')
              .update({
                created_by: update.created_by,
                member_ids: update.member_ids,
                member_names: update.member_names,
                member_roles: update.member_roles,
              })
              .eq('id', update.id);
            return {id: update.id, error};
          })
        ),
      ]);

    assertNoDbError(soleSpaceTxRes.error, 'Failed to query sole-space transaction receipts');
    for (const res of spaceUpdateResults) {
      assertNoDbError(res.error, `Failed to transfer/leave shared space ${res.id}`);
    }

    const allowedPrefixes = [
      `personal/${userId}/`,
      ...memberSpaces.map((sp) => `shared/${sp.id}/`),
    ];
    const soleSpacePrefixes = soleSpaceIds.map((id) => `shared/${id}/`);

    receiptPathsToDelete.push(...personalFiles);
    for (const files of soleSpaceFileLists) {
      receiptPathsToDelete.push(...files);
    }
    collectSafeReceiptPaths(
      personalTxRes.data as ReceiptPathRow[] | null,
      receiptPathsToDelete,
      allowedPrefixes
    );
    collectSafeReceiptPaths(
      authoredSpaceTxRes.data as ReceiptPathRow[] | null,
      receiptPathsToDelete,
      allowedPrefixes
    );
    collectSafeReceiptPaths(
      soleSpaceTxRes.data as ReceiptPathRow[] | null,
      receiptPathsToDelete,
      soleSpacePrefixes
    );

    // 2d. Remove all collected receipt images in batches
    const deletedReceiptCount = await removeStoragePathsInBatches(
      admin,
      RECEIPTS_BUCKET,
      receiptPathsToDelete
    );

    // 3a. Delete all disjoint user-scoped Postgres rows in parallel before deleting spaces/Auth user
    const [
      pushSubsRes,
      reminderPrefsRes,
      joinAttemptsRes,
      authoredSpaceRecordsRes,
      userRecordsRes,
      userProfileRes,
    ] = await Promise.all([
      admin.from('push_subscriptions').delete().eq('user_id', userId),
      admin.from('reminder_preferences').delete().eq('user_id', userId),
      admin.from('space_join_attempts').delete().eq('user_id', userId),
      admin.from('space_records').delete().eq('owner_id', userId),
      admin.from('user_records').delete().eq('owner_id', userId),
      admin.from('user_profiles').delete().eq('uid', userId),
    ]);

    assertNoDbError(pushSubsRes.error, 'Failed to delete push subscriptions');
    assertNoDbError(reminderPrefsRes.error, 'Failed to delete reminder preferences');
    assertNoDbError(joinAttemptsRes.error, 'Failed to delete space join attempts');
    assertNoDbError(authoredSpaceRecordsRes.error, 'Failed to delete authored shared records');
    assertNoDbError(userRecordsRes.error, 'Failed to delete personal records');
    assertNoDbError(userProfileRes.error, 'Failed to delete user profile');

    // 3b. Delete sole-member spaces after child deletes (cascades any remaining former-member rows)
    if (soleSpaceIds.length > 0) {
      const {error: deleteSoleSpacesErr} = await admin
        .from('spaces')
        .delete()
        .in('id', soleSpaceIds);
      assertNoDbError(deleteSoleSpacesErr, 'Failed to delete sole-member shared spaces');
    }

    // 4. Permanently delete the Supabase Auth account (so re-signing up starts fresh)
    const {error: deleteAuthErr} = await admin.auth.admin.deleteUser(userId);
    if (deleteAuthErr) {
      return jsonResponse(
        {ok: false, error: deleteAuthErr.message || 'Could not remove account login.'},
        500
      );
    }

    return jsonResponse({
      ok: true,
      deletedReceipts: deletedReceiptCount,
      deletedSoleSpaces: soleSpaceIds.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Account deletion failed.';
    return jsonResponse({ok: false, error: message}, 500);
  }
});
