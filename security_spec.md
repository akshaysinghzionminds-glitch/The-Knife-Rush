# Security Specification — Blade Arena 3D

## Data Invariants
1. Only verified `akshaysinghzionminds@gmail.com` (`email_verified == true`) is Super Admin (Owner). Granted admins are NEVER owners (`isSuperAdmin()` never checks `/adminGrants`).
2. Only the Owner can create, update, list, or delete `/adminGrants/{emailKey}` and `/bans/{banKey}`.
3. Each `/adminGrants/{emailKey}` document MUST declare a bounded `permissions` list allowlisting only the exact commands the Owner granted: `coins`, `crates`, `skills`, `weapons`, `characters`, `levels`, `waves`, `repair`, `unlockAll`, `moderateRooms`.
4. A regular user can only `get` their own `/adminGrants/{normalizedEmail}` doc and their own `/bans/{normalizedEmail}` or `/bans/{uid}` doc to verify their own status.
5. Banned users (matched in `/bans/` by normalized email key or Firebase UID) are denied ALL access to `/rooms/**` and lose all admin/moderation capabilities immediately.
6. Room moderation privileges across `/rooms/{roomCode}` and `/rooms/{roomCode}/members/{uid}` require either `isSuperAdmin()` OR an unbanned user whose `/adminGrants/{normalizedEmail}` contains `'moderateRooms'` in `permissions`.
7. Creating a `private` room requires `costPaid >= 10000`; creating a `worldwide` room requires `costPaid >= 500000`.
8. Joining a `worldwide` room MUST start with `status == 'pending'`; only the room host or a user with `canModerateRooms()` can approve/reject/kick a member.
9. Only `approved` members can update their own position/health/kills telemetry, and cannot self-modify `status`, `uid`, `roomCode`, or `joinedAt`.
10. Closed rooms (`status == 'closed'`) reject further non-admin updates.

## Dirty Dozen Attack Payloads
1. Unverified email spoofing `akshaysinghzionminds@gmail.com` tries to write `/adminGrants/attacker_gmail_com` → `PERMISSION_DENIED`.
2. Granted co-admin tries to create/update/delete `/adminGrants/friend_gmail_com` or escalate their own `permissions` → `PERMISSION_DENIED`.
3. Granted co-admin without `'moderateRooms'` tries to kick a player or close another user's room → `PERMISSION_DENIED`.
4. Granted co-admin tries to add an unknown command string `'owner'` to `permissions` → `PERMISSION_DENIED`.
5. Granted co-admin tries to write `/bans/some_uid` or delete their own ban doc → `PERMISSION_DENIED`.
6. Owner attempts to ban their own email (`akshaysinghzionminds@gmail.com`) or UID → `PERMISSION_DENIED`.
7. Banned user tries to create, list, or join any `/rooms/{roomCode}` → `PERMISSION_DENIED`.
8. Shadow field injection (`isOwner: true`) on `/adminGrants/{emailKey}`, `/bans/{banKey}`, or `/rooms/{roomCode}` → `PERMISSION_DENIED`.
9. Non-host tries to list private rooms → `PERMISSION_DENIED`.
10. Non-host tries to join a worldwide room directly with `status: 'approved'` → `PERMISSION_DENIED`.
11. Pending member tries to self-update `status` to `'approved'` → `PERMISSION_DENIED`.
12. Poisoned 1KB string in `reason`, `targetValue`, `roomCode`, or `displayName` → `PERMISSION_DENIED`.
