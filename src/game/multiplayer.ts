import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import {
  auth,
  db,
  handleFirestoreError,
  normalizeEmailKey,
  OperationType,
  OWNER_EMAIL,
  PRIVATE_ROOM_COST,
  WORLDWIDE_ROOM_COST,
} from '../firebase';
import type { DifficultyId } from './gameData';

export type RoomVisibility = 'private' | 'worldwide';
export type RoomStatus = 'lobby' | 'active' | 'closed';
export type MemberStatus = 'pending' | 'approved' | 'rejected' | 'kicked';

export const ADMIN_COMMANDS = [
  { id: 'coins', label: 'Coins', desc: 'Add coins' },
  { id: 'crates', label: 'Crates', desc: 'Grant crates' },
  { id: 'skills', label: 'Skills', desc: 'Grant/roll/refill skills' },
  { id: 'weapons', label: 'Weapons', desc: 'Unlock/equip weapon skins' },
  { id: 'characters', label: 'Characters', desc: 'Unlock/equip characters' },
  { id: 'levels', label: 'Levels', desc: 'Set Armor/Dmg/Gun Lv.' },
  { id: 'waves', label: 'Waves', desc: 'Jump to any wave' },
  { id: 'repair', label: 'Repair', desc: 'Full heal + armor + guns' },
  { id: 'unlockAll', label: 'Unlock All', desc: 'Unlock everything button' },
  { id: 'moderateRooms', label: 'Mod Rooms', desc: 'Kick/allow/close rooms' },
] as const;

export type AdminCommand = (typeof ADMIN_COMMANDS)[number]['id'];

const ALLOWED_COMMAND_SET = new Set<string>(ADMIN_COMMANDS.map((c) => c.id));
export const ALL_ADMIN_COMMAND_IDS: AdminCommand[] = ADMIN_COMMANDS.map((c) => c.id);

function sanitizePermissions(raw: unknown): AdminCommand[] {
  if (!Array.isArray(raw)) return [];
  const out: AdminCommand[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && ALLOWED_COMMAND_SET.has(item) && !out.includes(item as AdminCommand)) {
      out.push(item as AdminCommand);
    }
    if (out.length >= ADMIN_COMMANDS.length) break;
  }
  return out;
}

export interface AdminGrantDoc {
  emailKey: string;
  email: string;
  permissions: AdminCommand[];
  grantedBy: string;
}

export interface BanEntryDoc {
  banKey: string;
  targetType: 'email' | 'uid';
  targetValue: string;
  reason: string;
  bannedBy: string;
}

export interface AccessState {
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isBanned: boolean;
  banReason: string;
  permissions: AdminCommand[];
}

export interface RoomDoc {
  roomCode: string;
  name: string;
  hostUid: string;
  hostName: string;
  visibility: RoomVisibility;
  costPaid: number;
  difficulty: DifficultyId;
  waveNumber: number;
  status: RoomStatus;
}

export interface RoomMemberDoc {
  uid: string;
  roomCode: string;
  displayName: string;
  status: MemberStatus;
  characterName: string;
  knifeLabel: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  health: number;
  kills: number;
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function isOwnerUser(user: User | null): boolean {
  if (!user || !user.emailVerified || !user.email) return false;
  return user.email.toLowerCase() === OWNER_EMAIL;
}

export async function checkAdminStatus(user: User | null): Promise<AccessState> {
  if (!user || !user.emailVerified || !user.email) {
    return { isAdmin: false, isSuperAdmin: false, isBanned: false, banReason: '', permissions: [] };
  }
  if (isOwnerUser(user)) {
    return {
      isAdmin: true,
      isSuperAdmin: true,
      isBanned: false,
      banReason: '',
      permissions: [...ALL_ADMIN_COMMAND_IDS],
    };
  }
  const emailKey = normalizeEmailKey(user.email);
  try {
    const [emailBanSnap, uidBanSnap, grantSnap] = await Promise.all([
      getDoc(doc(db, 'bans', emailKey)),
      getDoc(doc(db, 'bans', user.uid)),
      getDoc(doc(db, 'adminGrants', emailKey)),
    ]);
    if (emailBanSnap.exists() || uidBanSnap.exists()) {
      const reason = String(
        (emailBanSnap.exists() ? emailBanSnap.data()?.reason : uidBanSnap.data()?.reason) ?? ''
      );
      return { isAdmin: false, isSuperAdmin: false, isBanned: true, banReason: reason, permissions: [] };
    }
    const permissions = grantSnap.exists() ? sanitizePermissions(grantSnap.data()?.permissions) : [];
    return {
      isAdmin: permissions.length > 0,
      isSuperAdmin: false,
      isBanned: false,
      banReason: '',
      permissions,
    };
  } catch (err) {
    console.warn('Access check failed:', err);
    return { isAdmin: false, isSuperAdmin: false, isBanned: false, banReason: '', permissions: [] };
  }
}

export function subscribeMyAccess(
  user: User,
  onChange: (state: AccessState) => void
): Unsubscribe {
  if (!user.emailVerified || !user.email) {
    onChange({ isAdmin: false, isSuperAdmin: false, isBanned: false, banReason: '', permissions: [] });
    return () => {};
  }
  if (isOwnerUser(user)) {
    onChange({
      isAdmin: true,
      isSuperAdmin: true,
      isBanned: false,
      banReason: '',
      permissions: [...ALL_ADMIN_COMMAND_IDS],
    });
    return () => {};
  }
  const emailKey = normalizeEmailKey(user.email);
  let emailBanned = false;
  let uidBanned = false;
  let emailBanReason = '';
  let uidBanReason = '';
  let perms: AdminCommand[] = [];

  const emit = () => {
    const isBanned = emailBanned || uidBanned;
    const banReason = emailBanReason || uidBanReason;
    onChange({
      isAdmin: !isBanned && perms.length > 0,
      isSuperAdmin: false,
      isBanned,
      banReason,
      permissions: isBanned ? [] : [...perms],
    });
  };

  const u1 = onSnapshot(
    doc(db, 'bans', emailKey),
    (snap) => {
      emailBanned = snap.exists();
      emailBanReason = snap.exists() ? String(snap.data()?.reason ?? '') : '';
      emit();
    },
    () => {}
  );
  const u2 = onSnapshot(
    doc(db, 'bans', user.uid),
    (snap) => {
      uidBanned = snap.exists();
      uidBanReason = snap.exists() ? String(snap.data()?.reason ?? '') : '';
      emit();
    },
    () => {}
  );
  const u3 = onSnapshot(
    doc(db, 'adminGrants', emailKey),
    (snap) => {
      perms = snap.exists() ? sanitizePermissions(snap.data()?.permissions) : [];
      emit();
    },
    () => {}
  );
  return () => {
    u1();
    u2();
    u3();
  };
}

export async function listAdminGrants(): Promise<AdminGrantDoc[]> {
  const path = 'adminGrants';
  try {
    const q = query(collection(db, path), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        emailKey: String(data.emailKey ?? d.id),
        email: String(data.email ?? ''),
        permissions: sanitizePermissions(data.permissions),
        grantedBy: String(data.grantedBy ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function grantAdminByEmail(
  email: string,
  permissions: AdminCommand[]
): Promise<AdminGrantDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required.');
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@') || cleanEmail.length > 254) {
    throw new Error('Enter a valid Gmail/email address.');
  }
  if (cleanEmail === OWNER_EMAIL) {
    throw new Error('Owner already has full access.');
  }
  const cleanPerms = sanitizePermissions(permissions);
  const emailKey = normalizeEmailKey(cleanEmail);
  const path = `adminGrants/${emailKey}`;
  try {
    const ref = doc(db, 'adminGrants', emailKey);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, {
        permissions: cleanPerms,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        emailKey,
        email: cleanEmail,
        permissions: cleanPerms,
        grantedBy: uid,
        grantedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { emailKey, email: cleanEmail, permissions: cleanPerms, grantedBy: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAdminPermissions(
  emailKey: string,
  permissions: AdminCommand[]
): Promise<AdminCommand[]> {
  const cleanPerms = sanitizePermissions(permissions);
  const path = `adminGrants/${emailKey}`;
  try {
    await updateDoc(doc(db, 'adminGrants', emailKey), {
      permissions: cleanPerms,
      updatedAt: serverTimestamp(),
    });
    return cleanPerms;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeAdminByKey(emailKey: string): Promise<void> {
  const path = `adminGrants/${emailKey}`;
  try {
    await deleteDoc(doc(db, 'adminGrants', emailKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listBans(): Promise<BanEntryDoc[]> {
  const path = 'bans';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        banKey: String(data.banKey ?? d.id),
        targetType: (data.targetType === 'uid' ? 'uid' : 'email') as 'email' | 'uid',
        targetValue: String(data.targetValue ?? d.id),
        reason: String(data.reason ?? ''),
        bannedBy: String(data.bannedBy ?? ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function banTargetId(
  rawTarget: string,
  rawReason = '',
  forcedType?: 'email' | 'uid'
): Promise<BanEntryDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required.');
  const trimmed = rawTarget.trim();
  if (trimmed.length < 3 || trimmed.length > 254) {
    throw new Error('Enter a valid email address or player ID (UID).');
  }
  const targetType: 'email' | 'uid' = forcedType ?? (trimmed.includes('@') ? 'email' : 'uid');
  const targetValue = targetType === 'email' ? trimmed.toLowerCase() : trimmed;
  if (targetValue.toLowerCase() === OWNER_EMAIL || targetValue === uid) {
    throw new Error('You cannot ban the owner account.');
  }
  const banKey = targetType === 'email' ? normalizeEmailKey(targetValue) : targetValue.replace(/[^a-zA-Z0-9_\-]/g, '');
  if (banKey.length < 3 || banKey.length > 128) {
    throw new Error('Player ID / email format is invalid.');
  }
  const reason = rawReason.trim().slice(0, 160);
  const path = `bans/${banKey}`;
  try {
    await setDoc(doc(db, 'bans', banKey), {
      banKey,
      targetType,
      targetValue,
      reason,
      bannedBy: uid,
      bannedAt: serverTimestamp(),
    });
    // If banning an email, also automatically strip any existing co-admin command grant
    if (targetType === 'email') {
      try {
        await deleteDoc(doc(db, 'adminGrants', banKey));
      } catch {
        // Ignore if user didn't have an admin grant
      }
    }
    return { banKey, targetType, targetValue, reason, bannedBy: uid };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function unbanByKey(banKey: string): Promise<void> {
  const path = `bans/${banKey}`;
  try {
    await deleteDoc(doc(db, 'bans', banKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createMultiplayerRoom(params: {
  name: string;
  visibility: RoomVisibility;
  difficulty: DifficultyId;
  hostName: string;
  characterName: string;
  knifeLabel: string;
}): Promise<RoomDoc> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in with Google first.');
  const roomCode = generateRoomCode();
  const costPaid = params.visibility === 'worldwide' ? WORLDWIDE_ROOM_COST : PRIVATE_ROOM_COST;
  const cleanName = params.name.trim().slice(0, 40) || `${params.hostName.slice(0, 20)}'s Room`;
  const cleanHost = params.hostName.trim().slice(0, 50) || 'Player';
  const roomPath = `rooms/${roomCode}`;

  try {
    await setDoc(doc(db, 'rooms', roomCode), {
      roomCode,
      name: cleanName,
      hostUid: uid,
      hostName: cleanHost,
      visibility: params.visibility,
      costPaid,
      difficulty: params.difficulty,
      waveNumber: 1,
      status: 'lobby',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'rooms', roomCode, 'members', uid), {
      uid,
      roomCode,
      displayName: cleanHost,
      status: 'approved',
      characterName: params.characterName.slice(0, 40) || 'Rookie',
      knifeLabel: params.knifeLabel.slice(0, 50) || 'Steel Dagger',
      x: 0,
      y: 0,
      z: 12,
      yaw: 0,
      health: 100,
      kills: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      roomCode,
      name: cleanName,
      hostUid: uid,
      hostName: cleanHost,
      visibility: params.visibility,
      costPaid,
      difficulty: params.difficulty,
      waveNumber: 1,
      status: 'lobby',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, roomPath);
  }
}

export async function listWorldwideRooms(): Promise<RoomDoc[]> {
  const path = 'rooms';
  try {
    const q = query(
      collection(db, path),
      where('visibility', '==', 'worldwide'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const x = d.data();
        return {
          roomCode: String(x.roomCode ?? d.id),
          name: String(x.name ?? 'Arena Room'),
          hostUid: String(x.hostUid ?? ''),
          hostName: String(x.hostName ?? 'Host'),
          visibility: (x.visibility === 'worldwide' ? 'worldwide' : 'private') as RoomVisibility,
          costPaid: Number(x.costPaid ?? WORLDWIDE_ROOM_COST),
          difficulty: (x.difficulty ?? 'Normal') as DifficultyId,
          waveNumber: Number(x.waveNumber ?? 1),
          status: (x.status ?? 'lobby') as RoomStatus,
        };
      })
      .filter((r) => r.status !== 'closed');
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinRoomByCode(params: {
  roomCode: string;
  displayName: string;
  characterName: string;
  knifeLabel: string;
}): Promise<{ room: RoomDoc; myStatus: MemberStatus }> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in with Google first.');
  const code = params.roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 12) {
    throw new Error('Enter a valid 6-character room code.');
  }

  const roomPath = `rooms/${code}`;
  let roomSnap;
  try {
    roomSnap = await getDoc(doc(db, 'rooms', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, roomPath);
  }
  if (!roomSnap.exists()) {
    throw new Error(`Room ${code} not found.`);
  }
  const x = roomSnap.data();
  const room: RoomDoc = {
    roomCode: String(x.roomCode ?? code),
    name: String(x.name ?? code),
    hostUid: String(x.hostUid ?? ''),
    hostName: String(x.hostName ?? 'Host'),
    visibility: (x.visibility === 'worldwide' ? 'worldwide' : 'private') as RoomVisibility,
    costPaid: Number(x.costPaid ?? 0),
    difficulty: (x.difficulty ?? 'Normal') as DifficultyId,
    waveNumber: Number(x.waveNumber ?? 1),
    status: (x.status ?? 'lobby') as RoomStatus,
  };
  if (room.status === 'closed') {
    throw new Error('This room has been closed by the host.');
  }

  const memberPath = `rooms/${code}/members/${uid}`;
  try {
    const existingMember = await getDoc(doc(db, 'rooms', code, 'members', uid));
    if (existingMember.exists()) {
      const st = existingMember.data().status as MemberStatus;
      return { room, myStatus: st };
    }
    const desiredStatus: MemberStatus =
      room.hostUid === uid || room.visibility === 'private' ? 'approved' : 'pending';
    await setDoc(doc(db, 'rooms', code, 'members', uid), {
      uid,
      roomCode: code,
      displayName: params.displayName.trim().slice(0, 50) || 'Player',
      status: desiredStatus,
      characterName: params.characterName.slice(0, 40) || 'Rookie',
      knifeLabel: params.knifeLabel.slice(0, 50) || 'Steel Dagger',
      x: 0,
      y: 0,
      z: 12,
      yaw: 0,
      health: 100,
      kills: 0,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { room, myStatus: desiredStatus };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, memberPath);
  }
}

export async function setMemberStatus(
  roomCode: string,
  memberUid: string,
  status: MemberStatus
): Promise<void> {
  const path = `rooms/${roomCode}/members/${memberUid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'members', memberUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushMyPresence(
  roomCode: string,
  payload: {
    displayName: string;
    characterName: string;
    knifeLabel: string;
    x: number;
    y: number;
    z: number;
    yaw: number;
    health: number;
    kills: number;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `rooms/${roomCode}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'members', uid), {
      displayName: payload.displayName.trim().slice(0, 50) || 'Player',
      characterName: payload.characterName.slice(0, 40) || 'Rookie',
      knifeLabel: payload.knifeLabel.slice(0, 50) || 'Steel Dagger',
      x: Math.max(-145, Math.min(145, Number(payload.x.toFixed(2)))),
      y: Math.max(-5, Math.min(75, Number(payload.y.toFixed(2)))),
      z: Math.max(-145, Math.min(145, Number(payload.z.toFixed(2)))),
      yaw: Math.max(-99, Math.min(99, Number(payload.yaw.toFixed(2)))),
      health: Math.max(0, Math.min(1000, Math.round(payload.health))),
      kills: Math.max(0, Math.round(payload.kills)),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-fatal throttle sync failure (e.g., kicked or offline)
    console.warn('Presence sync skipped:', err);
  }
}

export async function leaveRoom(roomCode: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const path = `rooms/${roomCode}/members/${uid}`;
  try {
    await deleteDoc(doc(db, 'rooms', roomCode, 'members', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function closeRoom(roomCode: string): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'closed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeRoom(
  roomCode: string,
  onData: (room: RoomDoc | null) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `rooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'rooms', roomCode),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const x = snap.data();
      onData({
        roomCode: String(x.roomCode ?? roomCode),
        name: String(x.name ?? roomCode),
        hostUid: String(x.hostUid ?? ''),
        hostName: String(x.hostName ?? 'Host'),
        visibility: (x.visibility === 'worldwide' ? 'worldwide' : 'private') as RoomVisibility,
        costPaid: Number(x.costPaid ?? 0),
        difficulty: (x.difficulty ?? 'Normal') as DifficultyId,
        waveNumber: Number(x.waveNumber ?? 1),
        status: (x.status ?? 'lobby') as RoomStatus,
      });
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeRoomMembers(
  roomCode: string,
  canSeeAllMembers: boolean,
  onData: (members: RoomMemberDoc[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const path = `rooms/${roomCode}/members`;
  const q = canSeeAllMembers
    ? query(collection(db, path), limit(30))
    : query(collection(db, path), where('status', '==', 'approved'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const x = d.data();
        return {
          uid: String(x.uid ?? d.id),
          roomCode: String(x.roomCode ?? roomCode),
          displayName: String(x.displayName ?? 'Player'),
          status: (x.status ?? 'pending') as MemberStatus,
          characterName: String(x.characterName ?? 'Rookie'),
          knifeLabel: String(x.knifeLabel ?? 'Steel Dagger'),
          x: Number(x.x ?? 0),
          y: Number(x.y ?? 0),
          z: Number(x.z ?? 12),
          yaw: Number(x.yaw ?? 0),
          health: Number(x.health ?? 100),
          kills: Number(x.kills ?? 0),
        };
      });
      onData(list);
    },
    (error) => {
      onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
