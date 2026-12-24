/**
 * delete-account — Supabase Edge Function (Deno)
 *
 * Deletes the calling user's account (Apple App Store Guideline 5.1.1(v)).
 *
 * Apple Sign-In token revocation (5.1.1(v)):
 *   When the user has a linked Apple identity, the client re-authenticates with
 *   Apple on the confirmation screen and passes the fresh single-use
 *   `appleAuthorizationCode` in the JSON body. This function signs an ES256
 *   client_secret JWT from the Apple `.p8` key in the server's function secrets,
 *   exchanges the code at `https://appleid.apple.com/auth/token`, and revokes
 *   the returned token at `https://appleid.apple.com/auth/revoke` BEFORE
 *   anonymizing/banning the account.
 *
 * Required secrets for Apple revocation (never committed):
 *   APPLE_TEAM_ID      (e.g. 762X6VC8GW)
 *   APPLE_KEY_ID       (10-char Sign in with Apple key ID)
 *   APPLE_PRIVATE_KEY  (full PEM contents of AuthKey_<KEY_ID>.p8; literal `\n` supported)
 *   APPLE_CLIENT_ID    (optional; defaults to `dev.borak.splitsnap`)
 *
 * Why anonymize instead of hard-delete:
 *   profiles.id → auth.users ON DELETE CASCADE, and expenses.paid_by /
 *   groups.owner_id are NOT NULL + RESTRICT. Hard-deleting the auth user would
 *   either fail (FK) or cascade away shared records, breaking other group
 *   members' settlement history. So we ANONYMIZE the profile and DISABLE login
 *   (ban + scrambled email/password): personal data is removed and the account
 *   can never be accessed again, while shared expense history stays intact as
 *   "Silinmiş Kullanıcı".
 *
 * verify_jwt = true (default) — only authenticated users can call this.
 *
 * Deploy:
 *   scripts/self-host/deploy-backend.sh
 */

import { createClient } from 'npm:@supabase/supabase-js@^2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const DEFAULT_APPLE_CLIENT_ID = 'dev.borak.splitsnap';

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function pemToDerBytes(rawPem: string): Uint8Array<ArrayBuffer> {
  const normalized = rawPem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function generateAppleClientSecret(params: {
  teamId: string;
  keyId: string;
  clientId: string;
  privateKeyPem: string;
}): Promise<string> {
  const encoder = new TextEncoder();
  const keyData = pemToDerBytes(params.privateKeyPem);
  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyData,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(
    encoder.encode(JSON.stringify({ alg: 'ES256', kid: params.keyId, typ: 'JWT' })),
  );
  const payload = base64UrlEncode(
    encoder.encode(
      JSON.stringify({
        iss: params.teamId,
        iat: now,
        exp: now + 300,
        aud: 'https://appleid.apple.com',
        sub: params.clientId,
      }),
    ),
  );

  const signingInput = `${header}.${payload}`;
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    cryptoKey,
    encoder.encode(signingInput),
  );

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function revokeAppleAuthorization(authorizationCode: string): Promise<{ ok: true } | { ok: false; code: string }> {
  const teamId = Deno.env.get('APPLE_TEAM_ID')?.trim();
  const keyId = Deno.env.get('APPLE_KEY_ID')?.trim();
  const privateKeyPem = Deno.env.get('APPLE_PRIVATE_KEY')?.trim();
  const clientId = Deno.env.get('APPLE_CLIENT_ID')?.trim() || DEFAULT_APPLE_CLIENT_ID;

  if (!teamId || !keyId || !privateKeyPem) {
    console.error('delete-account: missing APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY secrets');
    return { ok: false, code: 'apple_revoke_not_configured' };
  }

  let clientSecret: string;
  try {
    clientSecret = await generateAppleClientSecret({ teamId, keyId, clientId, privateKeyPem });
  } catch (err) {
    console.error('delete-account: failed to sign Apple client_secret', err instanceof Error ? err.message : String(err));
    return { ok: false, code: 'apple_revoke_failed' };
  }

  const tokenBody = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    code: authorizationCode,
    grant_type: 'authorization_code',
  });

  const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenBody.toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => '');
    console.error('delete-account: Apple /auth/token failed', tokenRes.status, errText);
    return { ok: false, code: 'apple_revoke_failed' };
  }

  const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
    refresh_token?: string;
    access_token?: string;
  };
  const tokenToRevoke = tokenJson.refresh_token || tokenJson.access_token;
  const tokenTypeHint = tokenJson.refresh_token ? 'refresh_token' : 'access_token';

  if (!tokenToRevoke) {
    console.error('delete-account: Apple /auth/token returned neither refresh_token nor access_token');
    return { ok: false, code: 'apple_revoke_failed' };
  }

  const revokeBody = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    token: tokenToRevoke,
    token_type_hint: tokenTypeHint,
  });

  const revokeRes = await fetch('https://appleid.apple.com/auth/revoke', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: revokeBody.toString(),
  });

  if (!revokeRes.ok) {
    const errText = await revokeRes.text().catch(() => '');
    console.error('delete-account: Apple /auth/revoke failed', revokeRes.status, errText);
    return { ok: false, code: 'apple_revoke_failed' };
  }

  return { ok: true };
}

function userHasAppleIdentity(user: {
  app_metadata?: { provider?: unknown; providers?: unknown };
  identities?: { provider?: unknown }[];
}): boolean {
  if (user.app_metadata?.provider === 'apple') return true;
  if (Array.isArray(user.app_metadata?.providers) && user.app_metadata.providers.includes('apple')) {
    return true;
  }
  if (Array.isArray(user.identities) && user.identities.some((i) => i.provider === 'apple')) {
    return true;
  }
  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return json({ error: 'unauthorized' }, 401);
  }

  let appleAuthorizationCode = '';
  try {
    const rawBody = await req.text();
    if (rawBody.trim().length > 0) {
      const parsed = JSON.parse(rawBody) as { appleAuthorizationCode?: unknown };
      if (typeof parsed?.appleAuthorizationCode === 'string') {
        appleAuthorizationCode = parsed.appleAuthorizationCode.trim();
      }
    }
  } catch {
    // Ignore malformed/empty body for backward compatibility with older clients.
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

  // 1. Identify the caller from their JWT.
  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userData.user) {
    return json({ error: 'unauthorized' }, 401);
  }
  const userId = userData.user.id;

  // 2. Revoke Sign in with Apple token when the account has an Apple identity.
  if (userHasAppleIdentity(userData.user)) {
    if (!appleAuthorizationCode) {
      return json({ error: 'apple_authorization_code_required' }, 400);
    }
    const revokeResult = await revokeAppleAuthorization(appleAuthorizationCode);
    if (!revokeResult.ok) {
      const status = revokeResult.code === 'apple_revoke_not_configured' ? 500 : 502;
      return json({ error: revokeResult.code }, status);
    }
  }

  // 3. Service-role client (bypasses RLS + admin API).
  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 4. Anonymize the profile (kept so shared expense/settlement history stays valid).
  const { error: profileErr } = await admin
    .from('profiles')
    .update({
      display_name: 'Silinmiş Kullanıcı',
      email: null,
      avatar_url: null,
      user_invite_code: `deleted-${userId}`,
    })
    .eq('id', userId);
  if (profileErr) {
    // Log the cause server-side only; the client gets a generic code.
    console.error('delete-account: profile anonymize failed', profileErr.message);
    return json({ error: 'profile_anonymize_failed' }, 500);
  }

  // 5. Disable login: ban + scramble email/password → account inaccessible, PII removed.
  const { error: banErr } = await admin.auth.admin.updateUserById(userId, {
    email: `deleted-${userId}@deleted.splitsnap.app`,
    password: crypto.randomUUID() + crypto.randomUUID(),
    ban_duration: '876000h', // ~100 years
    // GoTrue MERGES user_metadata, so `{}` would leave the signup name in
    // raw_user_meta_data. Null each key we (or Apple/Google sign-in) may set.
    user_metadata: { full_name: null, name: null, avatar_url: null, picture: null },
  });
  if (banErr) {
    console.error('delete-account: auth disable failed', banErr.message);
    return json({ error: 'auth_disable_failed' }, 500);
  }

  // 6. Soft-delete the auth user. Step 5 does not reach auth.identities, which keeps the
  //    name (and photo URL) Apple/Google or the sign-up form sent, and the provider's own user id:
  //    signing in again with the same Apple or Google account would find this banned user for
  //    good. A soft delete clears both and keeps the row, so profiles and shared history stay.
  const { error: softDeleteErr } = await admin.auth.admin.deleteUser(userId, true);
  if (softDeleteErr) {
    console.error('delete-account: soft delete failed', softDeleteErr.message);
    return json({ error: 'auth_disable_failed' }, 500);
  }

  return json({ ok: true }, 200);
});
