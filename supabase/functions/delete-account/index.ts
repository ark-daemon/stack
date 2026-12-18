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

    // 2a. Collect all Storage objects under `personal/{userId}`
    const personalFiles = await listAllObjectsUnderPrefix(
      admin,
      RECEIPTS_BUCKET,
      `personal/${userId}`
    );
    receiptPathsToDelete.push(...personalFiles);

    // 2b. Collect any receipt paths referenced in user's personal or shared transaction records
    const {data: personalTxRows} = await admin
      .from('user_records')
      .select('data')
      .eq('owner_id', userId)
      .eq('collection', 'transactions');

    for (const row of personalTxRows ?? []) {
      const path = (row?.data as {receiptPath?: unknown} | null)?.receiptPath;
      if (typeof path === 'string' && path.trim()) {
        receiptPathsToDelete.push(path.trim());
      }
    }

    const {data: authoredSpaceTxRows} = await admin
      .from('space_records')
      .select('data')
      .eq('owner_id', userId)
      .eq('collection', 'transactions');

    for (const row of authoredSpaceTxRows ?? []) {
      const path = (row?.data as {receiptPath?: unknown} | null)?.receiptPath;
      if (typeof path === 'string' && path.trim()) {
        receiptPathsToDelete.push(path.trim());
      }
    }

    // 2c. Handle shared spaces cleanly:
    //     - Sole member -> collect all `shared/{spaceId}/*` receipts & delete space
    //     - Other members remain -> remove user from member_ids / member_names / member_roles
    //       (transferring `created_by` if the deleting user was the creator)
    const {data: memberSpaces} = await admin
      .from('spaces')
      .select('id, created_by, member_ids, member_names, member_roles')
      .contains('member_ids', [userId]);

    const soleSpaceIds: string[] = [];
    for (const sp of memberSpaces ?? []) {
      const memberIds: string[] = Array.isArray(sp.member_ids) ? sp.member_ids : [];
      const remaining = memberIds.filter((id) => id !== userId);

      if (remaining.length === 0) {
        soleSpaceIds.push(sp.id);
        const spaceFiles = await listAllObjectsUnderPrefix(
          admin,
          RECEIPTS_BUCKET,
          `shared/${sp.id}`
        );
        receiptPathsToDelete.push(...spaceFiles);

        const {data: soleSpaceTxs} = await admin
          .from('space_records')
          .select('data')
          .eq('space_id', sp.id)
          .eq('collection', 'transactions');

        for (const row of soleSpaceTxs ?? []) {
          const path = (row?.data as {receiptPath?: unknown} | null)?.receiptPath;
          if (typeof path === 'string' && path.trim()) {
            receiptPathsToDelete.push(path.trim());
          }
        }
      } else {
        const nextNames: Record<string, string> = {...((sp.member_names as Record<string, string>) ?? {})};
        const nextRoles: Record<string, string> = {...((sp.member_roles as Record<string, string>) ?? {})};
        delete nextNames[userId];
        delete nextRoles[userId];
        const nextCreator = sp.created_by === userId ? remaining[0] : sp.created_by;
        if (nextCreator && !Object.values(nextRoles).includes('owner')) {
          nextRoles[nextCreator] = 'owner';
        }
        await admin
          .from('spaces')
          .update({
            created_by: nextCreator,
            member_ids: remaining,
            member_names: nextNames,
            member_roles: nextRoles,
          })
          .eq('id', sp.id);
      }
    }

    // 2d. Remove all collected receipt images in batches
    const deletedReceiptCount = await removeStoragePathsInBatches(
      admin,
      RECEIPTS_BUCKET,
      receiptPathsToDelete
    );

    // 3. Delete sole-member spaces & all user-scoped Postgres rows explicitly before deleting Auth user
    if (soleSpaceIds.length > 0) {
      await admin.from('space_records').delete().in('space_id', soleSpaceIds);
      await admin.from('spaces').delete().in('id', soleSpaceIds);
    }

    await admin.from('push_subscriptions').delete().eq('user_id', userId);
    await admin.from('reminder_preferences').delete().eq('user_id', userId);
    await admin.from('space_join_attempts').delete().eq('user_id', userId);
    await admin.from('space_records').delete().eq('owner_id', userId);
    await admin.from('user_records').delete().eq('owner_id', userId);
    await admin.from('user_profiles').delete().eq('uid', userId);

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
