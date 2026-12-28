import { useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Package,
  Menu,
  Play,
  X,
  Shield,
  Sword,
  Heart,
  Wrench,
  Crosshair,
  ShieldAlert,
  Sparkles,
  Dices,
  Users,
  LogIn,
  LogOut,
  Trash2,
  UserPlus,
  Ban,
  Gamepad2,
  Swords,
  Shirt,
  Flame,
} from 'lucide-react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  auth,
  googleProvider,
  OWNER_EMAIL,
  PRIVATE_ROOM_COST,
  testConnection,
  WORLDWIDE_ROOM_COST,
} from './firebase';
import { RoomsModal } from './components/RoomsModal';
import { LockerModal } from './components/LockerModal';
import { SkillCutsceneOverlay } from './components/SkillCutsceneOverlay';
import { SkillRollCutsceneOverlay } from './components/SkillRollCutsceneOverlay';
import { ChestCutsceneOverlay } from './components/ChestCutsceneOverlay';
import { MobileControls } from './components/MobileControls';
import { detectMobileDevice } from './game/mobileInput';
import {
  ADMIN_COMMANDS,
  AdminCommand,
  AdminGrantDoc,
  BanEntryDoc,
  banTargetId,
  closeRoom,
  createMultiplayerRoom,
  grantAdminByEmail,
  joinRoomByCode,
  leaveRoom,
  listAdminGrants,
  listBans,
  listWorldwideRooms,
  MemberStatus,
  pushMyPresence,
  revokeAdminByKey,
  RoomDoc,
  RoomMemberDoc,
  setMemberStatus,
  subscribeMyAccess,
  subscribeRoom,
  subscribeRoomMembers,
  unbanByKey,
  updateAdminPermissions,
} from './game/multiplayer';
import { HudSnapshot, KnifeArenaEngine } from './game/engine';
import {
  ABILITIES,
  AbilityId,
  CHARACTERS,
  DIFFICULTIES,
  DifficultyId,
  GAME_MODES,
  GAME_MODE_ORDER,
  GameModeId,
  HEAL_HP_COST,
  KNIFE_TYPES,
  MAX_MEDKITS,
  MEDKIT_COST,
  MEDKIT_HEAL_AMOUNT,
  RARITY_COLORS,
  RARITY_NAMES,
  SKILL_MAX_USES,
  SKILL_ROLL_COST,
  SKINS,
  STORM_DAMAGE,
  applyPlayerDamageUpgrade,
  getArmorMax,
  getArmorRepairCost,
  getArmorUpgradeCost,
  getCharacter,
  getDamageUpgradeCost,
  getGunDamage,
  getGunFireInterval,
  getGunRange,
  getGunUpgradeCost,
  knifeName,
  sameKnife,
} from './game/gameData';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<KnifeArenaEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [touchControlsOn, setTouchControlsOn] = useState<boolean>(() => detectMobileDevice());
  const [adminCoinsInput, setAdminCoinsInput] = useState('5000');
  const [adminLevelInput, setAdminLevelInput] = useState('20000');
  const [adminWaveInput, setAdminWaveInput] = useState('20000');
  const [adminWaveDiff, setAdminWaveDiff] = useState<DifficultyId>('Normal');
  const [lockerInitialTab, setLockerInitialTab] = useState<'chests' | 'skins' | 'loadout' | undefined>(undefined);
  const [pendingDuelInvite, setPendingDuelInvite] = useState<{ fromUid: string; fromName: string } | null>(null);
  const [adminKnifeType, setAdminKnifeType] = useState(0);
  const [adminKnifeSkin, setAdminKnifeSkin] = useState(12); // Poison Dagger default preview
  const [adminCharName, setAdminCharName] = useState(CHARACTERS[0]?.name ?? 'Rookie');
  const [adminGrantEmail, setAdminGrantEmail] = useState('');
  const [adminGrantPerms, setAdminGrantPerms] = useState<AdminCommand[]>([]);
  const [adminGrants, setAdminGrants] = useState<AdminGrantDoc[]>([]);
  const [adminManageMsg, setAdminManageMsg] = useState('');
  const [bansList, setBansList] = useState<BanEntryDoc[]>([]);
  const [banTargetInput, setBanTargetInput] = useState('');
  const [banReasonInput, setBanReasonInput] = useState('');
  const [isBanned, setIsBanned] = useState(false);
  const [banReason, setBanReason] = useState('');

  // Firebase Auth & Multiplayer Room State
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false);
  const [roomsBusy, setRoomsBusy] = useState(false);
  const [roomsMessage, setRoomsMessage] = useState('');
  const [activeRoom, setActiveRoom] = useState<RoomDoc | null>(null);
  const [myMemberStatus, setMyMemberStatus] = useState<MemberStatus | null>(null);
  const [roomMembers, setRoomMembers] = useState<RoomMemberDoc[]>([]);
  const [worldwideRooms, setWorldwideRooms] = useState<RoomDoc[]>([]);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    let engine: KnifeArenaEngine | null = null;
    try {
      engine = new KnifeArenaEngine(el, (snap) => {
        setHud(snap);
      });
      engineRef.current = engine;
      setWebglError(null);
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? err.message
          : 'WebGL context could not be initialized. Please reload the page.'
      );
    }
    return () => {
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Boot Firestore connectivity check and watch Google Auth + live granular permissions / ban status
  useEffect(() => {
    testConnection();
    let unsubAccess: (() => void) | null = null;
    const unsubAuth = onAuthStateChanged(auth, async (u) => {
      if (unsubAccess) {
        unsubAccess();
        unsubAccess = null;
      }
      setAuthUser(u);
      setAuthReady(true);
      if (!u) {
        setIsBanned(false);
        setBanReason('');
        setAdminGrants([]);
        setBansList([]);
        engineRef.current?.setAdminAccess(false, false, []);
        return;
      }
      unsubAccess = subscribeMyAccess(u, async (access) => {
        setIsBanned(access.isBanned);
        setBanReason(access.banReason);
        engineRef.current?.setAdminAccess(access.isAdmin, access.isSuperAdmin, access.permissions);
        if (access.isBanned) {
          setActiveRoom(null);
          setMyMemberStatus(null);
          setRoomMembers([]);
          setRoomsOpen(false);
          engineRef.current?.syncRemotePlayers([], null);
        }
        if (access.isSuperAdmin) {
          try {
            const [grants, bans] = await Promise.all([listAdminGrants(), listBans()]);
            setAdminGrants(grants);
            setBansList(bans);
          } catch {
            setAdminGrants([]);
            setBansList([]);
          }
        } else {
          setAdminGrants([]);
          setBansList([]);
        }
      });
    });
    return () => {
      if (unsubAccess) unsubAccess();
      unsubAuth();
    };
  }, []);

  // Listen for friend duel proposals across open sessions/tabs
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    let ch: BroadcastChannel | null = null;
    try {
      ch = new BroadcastChannel('blade_arena_duels');
      ch.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as {
          type?: string;
          fromUid?: string;
          fromName?: string;
          toUid?: string;
        } | null;
        if (!msg || msg.type !== 'duel_challenge') return;
        const myUid = authUser?.uid ?? 'local';
        if (msg.fromUid && msg.fromUid === myUid) return;
        if (msg.toUid && msg.toUid !== myUid && msg.toUid !== 'all') return;
        setPendingDuelInvite({
          fromUid: msg.fromUid ?? 'friend',
          fromName: msg.fromName ?? 'Friend',
        });
      };
    } catch {
      // Safe fallback
    }
    return () => {
      ch?.close();
    };
  }, [authUser?.uid]);

  // Inform game engine when Rooms modal or ban overlay is open so pointer lock & movement pause cleanly
  useEffect(() => {
    engineRef.current?.setExternalModalOpen(roomsOpen || isBanned);
  }, [roomsOpen, isBanned]);

  // Live subscribe to active multiplayer room metadata and members
  const activeRoomCode = activeRoom?.roomCode ?? null;
  const activeHostUid = activeRoom?.hostUid ?? null;
  const authUid = authUser?.uid ?? null;
  const canModRoomsNow = Boolean(
    hud?.isSuperAdmin || hud?.adminPermissions.includes('moderateRooms')
  );
  useEffect(() => {
    if (!authReady || !authUid || !activeRoomCode || isBanned) {
      engineRef.current?.syncRemotePlayers([], null);
      return;
    }
    const canSeeAll = activeHostUid === authUid || canModRoomsNow;
    const unsubRoom = subscribeRoom(
      activeRoomCode,
      (r) => {
        if (!r || r.status === 'closed') {
          setActiveRoom(null);
          setMyMemberStatus(null);
          setRoomMembers([]);
          setRoomsMessage('The room was closed by the host.');
          engineRef.current?.syncRemotePlayers([], null);
          return;
        }
        setActiveRoom(r);
      },
      () => {}
    );
    const unsubMembers = subscribeRoomMembers(
      activeRoomCode,
      canSeeAll,
      (list) => {
        setRoomMembers(list);
        const me = list.find((m) => m.uid === authUid);
        if (me) setMyMemberStatus(me.status);
        engineRef.current?.syncRemotePlayers(list, authUid);
      },
      () => {}
    );
    return () => {
      unsubRoom();
      unsubMembers();
    };
  }, [authReady, authUid, activeRoomCode, activeHostUid, canModRoomsNow, isBanned]);

  // Push local player position/animation telemetry ~700ms while approved inside a room
  useEffect(() => {
    if (!authUser || !activeRoomCode || myMemberStatus !== 'approved') return;
    const displayName = authUser.displayName || authUser.email?.split('@')[0] || 'Player';
    const interval = window.setInterval(() => {
      const eng = engineRef.current;
      if (!eng) return;
      const p = eng.getLocalPresence();
      pushMyPresence(activeRoomCode, {
        displayName,
        ...p,
      });
    }, 700);
    return () => window.clearInterval(interval);
  }, [authUser, activeRoomCode, myMemberStatus]);

  const handleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setRoomsMessage('');
    } catch (err) {
      setRoomsMessage(err instanceof Error ? err.message : 'Google sign-in failed.');
    }
  };

  const handleSignOut = async () => {
    if (activeRoom) {
      try {
        await leaveRoom(activeRoom.roomCode);
      } catch {
        // Ignore cleanup failure
      }
      setActiveRoom(null);
      setRoomMembers([]);
      setMyMemberStatus(null);
    }
    await signOut(auth);
  };

  const handleOpenRooms = async () => {
    setRoomsOpen(true);
    if (authUser && !activeRoom) {
      try {
        setWorldwideRooms(await listWorldwideRooms());
      } catch {
        // Non-fatal preview refresh
      }
    }
  };

  const handleRefreshWorldwide = async () => {
    setRoomsBusy(true);
    try {
      const list = await listWorldwideRooms();
      setWorldwideRooms(list);
      setRoomsMessage(`Loaded ${list.length} worldwide room${list.length === 1 ? '' : 's'}.`);
    } catch (err) {
      setRoomsMessage(err instanceof Error ? err.message : 'Could not load worldwide rooms.');
    } finally {
      setRoomsBusy(false);
    }
  };

  const handleCreateRoom = async (
    name: string,
    visibility: 'private' | 'worldwide',
    difficulty: DifficultyId
  ) => {
    const eng = engineRef.current;
    if (!authUser || !eng) return;
    const cost = visibility === 'worldwide' ? WORLDWIDE_ROOM_COST : PRIVATE_ROOM_COST;
    if (!eng.spendCoins(cost)) {
      setRoomsMessage(`Need ${cost.toLocaleString()} coins to create a ${visibility} room.`);
      return;
    }
    setRoomsBusy(true);
    try {
      const pres = eng.getLocalPresence();
      const created = await createMultiplayerRoom({
        name,
        visibility,
        difficulty,
        hostName: authUser.displayName || authUser.email?.split('@')[0] || 'Host',
        characterName: pres.characterName,
        knifeLabel: pres.knifeLabel,
      });
      setActiveRoom(created);
      setMyMemberStatus('approved');
      setRoomsMessage(
        visibility === 'private'
          ? `Private room created! Share code ${created.roomCode} with friends.`
          : `Worldwide room live! Approve players in the request list below.`
      );
    } catch (err) {
      eng.refundCoins(cost);
      setRoomsMessage(err instanceof Error ? err.message : 'Could not create room (coins refunded).');
    } finally {
      setRoomsBusy(false);
    }
  };

  const handleJoinRoom = async (code: string) => {
    const eng = engineRef.current;
    if (!authUser || !eng) return;
    setRoomsBusy(true);
    try {
      const pres = eng.getLocalPresence();
      const res = await joinRoomByCode({
        roomCode: code,
        displayName: authUser.displayName || authUser.email?.split('@')[0] || 'Player',
        characterName: pres.characterName,
        knifeLabel: pres.knifeLabel,
      });
      setActiveRoom(res.room);
      setMyMemberStatus(res.myStatus);
      setRoomsMessage(
        res.myStatus === 'approved'
          ? `Joined ${res.room.name} (${res.room.roomCode})!`
          : `Join request sent to ${res.room.hostName}. Waiting for approval...`
      );
    } catch (err) {
      setRoomsMessage(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setRoomsBusy(false);
    }
  };

  const handleApproveMember = async (uid: string) => {
    if (!activeRoom) return;
    try {
      await setMemberStatus(activeRoom.roomCode, uid, 'approved');
    } catch (err) {
      setRoomsMessage(err instanceof Error ? err.message : 'Could not approve player.');
    }
  };

  const handleRejectOrKick = async (uid: string, action: 'rejected' | 'kicked') => {
    if (!activeRoom) return;
    try {
      await setMemberStatus(activeRoom.roomCode, uid, action);
    } catch (err) {
      setRoomsMessage(err instanceof Error ? err.message : 'Action failed.');
    }
  };

  const handleLeaveRoom = async () => {
    if (!activeRoom) return;
    setRoomsBusy(true);
    try {
      await leaveRoom(activeRoom.roomCode);
    } catch {
      // Ignore delete race
    } finally {
      setActiveRoom(null);
      setMyMemberStatus(null);
      setRoomMembers([]);
      engineRef.current?.syncRemotePlayers([], null);
      setRoomsBusy(false);
      setRoomsMessage('Left room.');
    }
  };

  const handleCloseRoom = async () => {
    if (!activeRoom) return;
    setRoomsBusy(true);
    try {
      await closeRoom(activeRoom.roomCode);
      setActiveRoom(null);
      setMyMemberStatus(null);
      setRoomMembers([]);
      engineRef.current?.syncRemotePlayers([], null);
      setRoomsMessage('Room closed.');
    } catch (err) {
      setRoomsMessage(err instanceof Error ? err.message : 'Could not close room.');
    } finally {
      setRoomsBusy(false);
    }
  };

  const toggleNewGrantPerm = (cmd: AdminCommand) => {
    setAdminGrantPerms((prev) =>
      prev.includes(cmd) ? prev.filter((c) => c !== cmd) : [...prev, cmd]
    );
  };

  const handleGrantAdmin = async () => {
    try {
      if (adminGrantPerms.length === 0) {
        setAdminManageMsg('Select at least one command to grant.');
        return;
      }
      const created = await grantAdminByEmail(adminGrantEmail, adminGrantPerms);
      setAdminGrants((prev) => [
        ...prev.filter((g) => g.emailKey !== created.emailKey),
        created,
      ]);
      setAdminGrantEmail('');
      setAdminGrantPerms([]);
      setAdminManageMsg(`Granted ${created.permissions.length} command(s) to ${created.email} (Not Owner).`);
    } catch (err) {
      setAdminManageMsg(err instanceof Error ? err.message : 'Could not grant commands.');
    }
  };

  const handleToggleExistingPerm = async (grant: AdminGrantDoc, cmd: AdminCommand) => {
    const nextPerms = grant.permissions.includes(cmd)
      ? grant.permissions.filter((c) => c !== cmd)
      : [...grant.permissions, cmd];
    try {
      const saved = await updateAdminPermissions(grant.emailKey, nextPerms);
      setAdminGrants((prev) =>
        prev.map((g) => (g.emailKey === grant.emailKey ? { ...g, permissions: saved } : g))
      );
      setAdminManageMsg(`Updated ${grant.email}: ${saved.length} command(s) allowed.`);
    } catch (err) {
      setAdminManageMsg(err instanceof Error ? err.message : 'Could not update commands.');
    }
  };

  const handleRevokeAdmin = async (emailKey: string, email: string) => {
    try {
      await revokeAdminByKey(emailKey);
      setAdminGrants((prev) => prev.filter((g) => g.emailKey !== emailKey));
      setAdminManageMsg(`Removed admin command access from ${email}.`);
    } catch (err) {
      setAdminManageMsg(err instanceof Error ? err.message : 'Could not remove access.');
    }
  };

  const handleBanTarget = async (rawTarget?: string, rawReason?: string, forcedType?: 'email' | 'uid') => {
    const target = (rawTarget ?? banTargetInput).trim();
    const reason = (rawReason ?? banReasonInput).trim();
    if (!target) {
      setAdminManageMsg('Enter a player email or ID (UID) to ban.');
      return;
    }
    try {
      const entry = await banTargetId(target, reason, forcedType);
      setBansList((prev) => [...prev.filter((b) => b.banKey !== entry.banKey), entry]);
      if (entry.targetType === 'email') {
        setAdminGrants((prev) => prev.filter((g) => g.emailKey !== entry.banKey));
      }
      if (!rawTarget) {
        setBanTargetInput('');
        setBanReasonInput('');
      }
      setAdminManageMsg(`Banned ${entry.targetType.toUpperCase()}: ${entry.targetValue}.`);
    } catch (err) {
      setAdminManageMsg(err instanceof Error ? err.message : 'Could not ban ID.');
    }
  };

  const handleUnban = async (banKey: string, value: string) => {
    try {
      await unbanByKey(banKey);
      setBansList((prev) => prev.filter((b) => b.banKey !== banKey));
      setAdminManageMsg(`Unbanned ${value}.`);
    } catch (err) {
      setAdminManageMsg(err instanceof Error ? err.message : 'Could not unban ID.');
    }
  };

  const handleQuickBanFromRoom = async (targetUid: string, label: string) => {
    try {
      const entry = await banTargetId(targetUid, `Banned from room (${label})`, 'uid');
      setBansList((prev) => [...prev.filter((b) => b.banKey !== entry.banKey), entry]);
      if (activeRoom) {
        try {
          await setMemberStatus(activeRoom.roomCode, targetUid, 'kicked');
        } catch {
          // Ignore kick race if already removed
        }
      }
      setRoomsMessage(`Banned player ID for ${label} (${targetUid}).`);
    } catch (err) {
      setRoomsMessage(err instanceof Error ? err.message : 'Could not ban player ID.');
    }
  };

  const hasCmd = (cmd: AdminCommand): boolean =>
    Boolean(hud?.isSuperAdmin || hud?.adminPermissions.includes(cmd));

  const healthPct = hud ? Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100)) : 100;
  const healthColor = healthPct > 50 ? '#22c55e' : healthPct > 25 ? '#f59e0b' : '#ef4444';
  const armorPct =
    hud && hud.armorMax > 0 ? Math.max(0, Math.min(100, (hud.armorHp / hud.armorMax) * 100)) : 0;
  const showPlayHud =
    hud && !hud.menuOpen && !hud.lockerOpen && !hud.shopOpen && !hud.adminOpen && !roomsOpen;

  const equippedKnifeDef = hud ? KNIFE_TYPES[hud.save.equippedKnife.type] ?? KNIFE_TYPES[0] : KNIFE_TYPES[0];
  const currentKnifeDmg = hud ? applyPlayerDamageUpgrade(equippedKnifeDef.damage, hud.damageLevel) : equippedKnifeDef.damage;
  const nextKnifeDmg = hud ? applyPlayerDamageUpgrade(equippedKnifeDef.damage, hud.damageLevel + 1) : equippedKnifeDef.damage;
  const currentStormDmg = hud ? applyPlayerDamageUpgrade(STORM_DAMAGE, hud.damageLevel) : STORM_DAMAGE;
  const nextStormDmg = hud ? applyPlayerDamageUpgrade(STORM_DAMAGE, hud.damageLevel + 1) : STORM_DAMAGE;
  const armorUpgradeCost = hud ? getArmorUpgradeCost(hud.armorLevel) : 0;
  const nextArmorMax = hud ? getArmorMax(hud.armorLevel + 1) : 100;
  const armorRepairCost = hud ? getArmorRepairCost(hud.armorHp, hud.armorMax) : 0;
  const damageUpgradeCost = hud ? getDamageUpgradeCost(hud.damageLevel) : 0;
  const gunUpgradeCost = hud ? getGunUpgradeCost(hud.gunLevel) : 0;
  const currentGunDmg = hud ? getGunDamage(hud.gunLevel) : getGunDamage(1);
  const nextGunDmg = hud ? getGunDamage(hud.gunLevel + 1) : getGunDamage(2);
  const currentGunRate = hud ? (1 / getGunFireInterval(hud.gunLevel)).toFixed(1) : '1.4';
  const nextGunRate = hud ? (1 / getGunFireInterval(hud.gunLevel + 1)).toFixed(1) : '1.5';
  const currentGunRange = hud ? Math.round(getGunRange(hud.gunLevel)) : 22;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#6b91bf]">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="fixed inset-0 z-0" />

      {/* Screen tint overlay for Asura cutscene / slow-mo / hit flash */}
      {hud && (
        <div
          className="fixed inset-0 z-10 pointer-events-none transition-colors duration-300"
          style={{ backgroundColor: hud.shadeColor }}
        />
      )}

      {/* Asura / Cinematic Banner */}
      {hud && hud.bannerText && (
        <div className="fixed inset-x-0 top-1/4 z-20 pointer-events-none flex justify-center px-4">
          <div className="font-display text-4xl sm:text-6xl font-bold tracking-wider text-white drop-shadow-[0_4px_16px_rgba(0,0,0,0.85)] text-center">
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* Minimal Top-Left Gameplay Telemetry */}
      {hud && (
        <div className="fixed top-2 left-2 sm:top-4 sm:left-4 z-20 pointer-events-none flex flex-col gap-0.5 sm:gap-1 max-w-[54vw] sm:max-w-none text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
          {hud.inWave ? (
            <>
              {hud.gameMode === 'duel' ? (
                <>
                  <div className="font-display text-sm sm:text-xl font-bold tracking-wide leading-tight flex items-center gap-1.5 text-sky-300">
                    <Swords className="w-4 h-4 sm:w-5 sm:h-5" />
                    <span>
                      Duel Room{hud.duelFriendName ? ` · vs ${hud.duelFriendName}` : ' · 10 FFA'}
                    </span>
                  </div>
                  <div className="text-[10px] sm:text-xs font-medium text-sky-200 font-mono-num truncate">
                    {hud.botsLeft} rival bots + you · +{hud.waveKillReward.toLocaleString()} coins/KO
                  </div>
                </>
              ) : hud.gameMode === 'blitz' ? (
                <>
                  <div className="font-display text-sm sm:text-xl font-bold tracking-wide leading-tight text-fuchsia-300">
                    FFA Blitz · <span className="font-mono-num text-white">{hud.enemiesKilled}</span> KOs
                  </div>
                  <div className="text-[10px] sm:text-xs font-medium text-fuchsia-200 font-mono-num truncate">
                    {hud.botsLeft} rivals fighting everyone · 1.5× coins
                  </div>
                </>
              ) : (
                <>
                  <div className="font-display text-sm sm:text-xl font-bold tracking-wide leading-tight">
                    {hud.gameMode === 'boss' ? 'Boss Rush ' : 'Wave '}
                    <span className="font-mono-num text-amber-300">{hud.waveNumber}</span>
                    <span className="mx-1.5 sm:mx-2 text-white/40">·</span>
                    <span className="font-mono-num text-amber-300">{hud.enemiesKilled}</span>/
                    <span className="font-mono-num">{hud.enemiesTarget}</span>
                    <span className="ml-1.5 sm:ml-2.5 text-xs sm:text-sm font-semibold text-red-300 font-mono-num">
                      Left: {hud.botsLeft}
                    </span>
                  </div>
                  <div className="text-[10px] sm:text-xs font-medium text-amber-200 font-mono-num truncate">
                    {hud.gameMode ? GAME_MODES[hud.gameMode].name : 'Wave'} · +{hud.waveKillReward.toLocaleString()} coins/kill
                  </div>
                </>
              )}
              <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-sm font-bold text-amber-300 font-mono-num">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span>Streak: {hud.duelStreak}</span>
                <span className="text-white/50 text-[10px] sm:text-xs font-normal">
                  (Best: {hud.save.bestDuelStreak ?? 0})
                </span>
              </div>
            </>
          ) : hud.nextWaveIn > 0 ? (
            <>
              <div className="font-display text-sm sm:text-xl font-bold tracking-wide leading-tight">
                Wave <span className="font-mono-num text-amber-300">{hud.waveNumber + 1}</span> in{' '}
                <span className="font-mono-num text-sky-300">{hud.nextWaveIn.toFixed(1)}s</span>
              </div>
              <div className="text-[10px] sm:text-xs font-medium text-amber-200">
                Upgrade Armor & Damage before the next wave
              </div>
            </>
          ) : (
            <div className="font-display text-sm sm:text-xl font-bold tracking-wide leading-tight">
              City Lobby
              <span className="hidden lg:inline ml-2.5 text-sm font-semibold text-amber-300">
                Press [P] to choose mode
              </span>
            </div>
          )}
          <div className="text-[11px] sm:text-sm font-medium text-slate-100 font-mono-num">
            Storm{touchControlsOn ? '' : ' [F]'}: {hud.stormCharges} · {hud.killProgress}/{hud.killsPerStorm}
          </div>
          <div className="text-[11px] sm:text-sm font-medium text-slate-100 font-mono-num truncate">
            {hud.equippedAbility
              ? `${ABILITIES[hud.equippedAbility].name}: ${
                  hud.abilityCooldown <= 0 ? 'Ready' : `${hud.abilityCooldown.toFixed(1)}s`
                } (${hud.abilityUsesLeft}/${hud.abilityMaxUses})`
              : 'Skill: None'}
            <span className="hidden sm:inline">
              <span className="mx-2 text-white/40">·</span>
              Slide [C]: {hud.slideCooldown <= 0 ? 'Ready' : `${hud.slideCooldown.toFixed(1)}s`}
            </span>
          </div>
          <div className="hidden sm:block text-xs font-medium text-sky-200 font-mono-num">
            Armor Lv.{hud.armorLevel}
            <span className="mx-2 text-white/40">·</span>
            Dmg Lv.{hud.damageLevel}
            <span className="mx-2 text-white/40">·</span>
            Guns Lv.{hud.gunLevel}
            {hud.battleActive && (
              <span
                className={`ml-1.5 ${
                  hud.gunsAlive < hud.gunsTotal ? 'text-rose-300 font-semibold' : 'text-emerald-300'
                }`}
              >
                ({hud.gunsAlive}/{hud.gunsTotal} active)
              </span>
            )}
          </div>
        </div>
      )}

      {/* Top-Right Coins & Quick Utility Buttons */}
      {hud && (
        <div className="fixed top-2 right-2 sm:top-4 sm:right-4 z-20 flex flex-wrap justify-end items-center gap-1 sm:gap-1.5 max-w-[54vw] lg:max-w-none">
          <div className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-slate-950/75 border border-white/15 text-amber-300 font-mono-num text-[11px] sm:text-sm font-semibold whitespace-nowrap">
            {hud.coins.toLocaleString()} <span className="hidden lg:inline">coins</span>
          </div>
          <button
            type="button"
            onClick={() => engineRef.current?.openShop()}
            className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-sky-600/90 hover:bg-sky-500 border border-sky-300/60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Upgrades & Repair Shop (U)"
          >
            <Shield className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden lg:inline">Upgrades [U]</span>
            <span className="hidden sm:inline lg:hidden">Shop</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setLockerInitialTab('chests');
              engineRef.current?.openLocker();
            }}
            className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-slate-950/75 hover:bg-slate-900/90 border border-white/15 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Crates & Locker"
          >
            <Package className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
            <span className="hidden lg:inline">Locker</span>
            {hud.save.crates.length > 0 && (
              <span className="font-mono-num text-amber-300">({hud.save.crates.length})</span>
            )}
          </button>
          <button
            type="button"
            onClick={handleOpenRooms}
            className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-indigo-600/90 hover:bg-indigo-500 border border-indigo-300/50 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Multiplayer Rooms"
          >
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden lg:inline">
              {activeRoom
                ? `${activeRoom.roomCode} (${roomMembers.filter((m) => m.status === 'approved').length})`
                : 'Rooms'}
            </span>
          </button>
          <button
            type="button"
            data-testid="toggle-touch-btn"
            onClick={() => setTouchControlsOn((prev) => !prev)}
            className={`p-1.5 sm:p-2 rounded border transition-colors cursor-pointer ${
              touchControlsOn
                ? 'bg-emerald-500/90 border-emerald-200 text-slate-950'
                : 'bg-slate-950/75 hover:bg-slate-900/90 border-white/15 text-slate-200'
            }`}
            title={touchControlsOn ? 'Hide mobile touch controls' : 'Show mobile touch controls'}
            aria-label="Toggle touch controls"
          >
            <Gamepad2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          </button>
          {authUser ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="p-1.5 sm:p-2 rounded bg-slate-950/75 hover:bg-slate-900/90 border border-white/15 text-emerald-300 hover:text-white transition-colors cursor-pointer"
              title={`Signed in as ${authUser.email} — Sign out`}
            >
              <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-slate-950/75 hover:bg-slate-900/90 border border-white/15 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Sign in with Google"
            >
              <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-300" />
              <span className="hidden lg:inline">Sign In</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => engineRef.current?.toggleMute()}
            className="p-1.5 sm:p-2 rounded bg-slate-950/75 hover:bg-slate-900/90 border border-white/15 text-white transition-colors cursor-pointer"
            title={hud.muted ? 'Unmute audio' : 'Mute audio'}
          >
            {hud.muted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
          </button>
          {hud.adminAuthorized && (
            <button
              type="button"
              onClick={() => engineRef.current?.openAdmin()}
              className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-violet-600/90 hover:bg-violet-500 border border-violet-300/60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Open Admin Access Panel (G)"
            >
              <ShieldAlert className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden lg:inline">Admin [G]</span>
            </button>
          )}
          <button
            type="button"
            data-testid="open-custom-skin-btn"
            onClick={() => {
              setLockerInitialTab('loadout');
              engineRef.current?.openLocker();
            }}
            className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-purple-600/85 hover:bg-purple-500 border border-purple-300/60 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Create Your Custom Character Skin"
          >
            <Shirt className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden lg:inline">My Skin</span>
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.openMenu('Choose one of the 4 game modes')}
            className="flex items-center gap-1 sm:gap-1.5 px-2 py-1 sm:px-2.5 sm:py-1.5 rounded bg-amber-500/90 hover:bg-amber-400 border border-amber-300 text-slate-950 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Choose Mode (P)"
          >
            <Menu className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span className="hidden lg:inline">Modes [P]</span>
          </button>
        </div>
      )}

      {/* Center Crosshair + Hitmarker */}
      {showPlayHud && (
        <div className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <span className="text-white/90 text-2xl font-light leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
              +
            </span>
            {hud.hitMarker > 0.08 && (
              <span
                className="absolute text-amber-300 text-3xl font-bold leading-none"
                style={{ opacity: hud.hitMarker }}
              >
                ×
              </span>
            )}
          </div>
        </div>
      )}

      {/* Friendly fallback if WebGL is temporarily blocked by the browser */}
      {webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-center text-white">
          <div className="max-w-md rounded-xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
            <h1 className="font-display text-2xl font-bold text-amber-300 mb-2">
              3D Graphics Unavailable
            </h1>
            <p className="text-sm text-slate-300 mb-4">
              Your browser temporarily paused 3D rendering for this tab. Reload the page to restart Blade Arena 3D.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm cursor-pointer transition-colors"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Top-Center Enemy Warning Banner, Status & Crate Drop Toast */}
      {hud && (hud.warningText || hud.statusText || hud.toastText) && (
        <div className="fixed top-20 inset-x-0 z-20 pointer-events-none flex flex-col items-center gap-2 px-4">
          {hud.warningText && (
            <div className="max-w-3xl px-6 py-3 rounded-lg bg-red-950/92 border border-red-400/80 text-amber-200 font-display text-base sm:text-xl font-bold tracking-wide text-center shadow-2xl whitespace-pre-line leading-snug">
              {hud.warningText}
            </div>
          )}
          {hud.statusText && !hud.warningText && (
            <div className="font-display text-xl sm:text-2xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              {hud.statusText}
            </div>
          )}
          {hud.toastText && (
            <div
              className="px-4 py-1 rounded bg-slate-950/85 border border-white/15 font-display text-lg font-bold tracking-wide"
              style={{ color: hud.toastColor }}
            >
              {hud.toastText}
            </div>
          )}
        </div>
      )}

      {/* Bottom-Center Health Bar, NPC Prompt, Trainer Dialogue & Controls Hint */}
      {showPlayHud && (
        <div
          className={`fixed inset-x-0 z-20 pointer-events-none flex flex-col items-center gap-1.5 sm:gap-2 px-3 ${
            touchControlsOn ? 'bottom-44 sm:bottom-3' : 'bottom-4'
          }`}
        >
          {hud.promptText && !touchControlsOn && (
            <div className="px-3.5 py-1.5 rounded bg-slate-950/80 border border-amber-400/40 text-amber-200 text-sm font-medium">
              {hud.promptText}
            </div>
          )}
          {hud.dialogueText && (
            <div className="max-w-lg px-3 sm:px-4 py-1.5 sm:py-2 rounded bg-slate-950/88 border border-sky-400/35 text-slate-100 text-xs sm:text-sm text-center">
              <span className="text-sky-300 font-semibold mr-1.5">
                {hud.dialogueSpeaker || 'Citizen'}:
              </span>
              {hud.dialogueText}
            </div>
          )}

          {/* Armor & Health bar */}
          <div
            className={`rounded-lg bg-slate-950/75 border border-sky-300/20 px-2.5 py-1.5 backdrop-blur-[2px] ${
              touchControlsOn ? 'w-56 sm:w-64' : 'w-72 sm:w-80'
            }`}
          >
            <div className="flex justify-between text-xs font-mono-num mb-1">
              {hud.armorLevel > 0 ? (
                <>
                  <span className="text-sky-300 font-semibold">Armor Lv.{hud.armorLevel}</span>
                  <span className={hud.armorHp > 0 ? 'text-sky-200' : 'text-red-300'}>
                    {hud.armorHp}/{hud.armorMax}
                  </span>
                </>
              ) : (
                <span className="text-slate-200">No Armor — Press [U] to buy</span>
              )}
            </div>
            <div className="w-full h-2 rounded bg-slate-900 border border-sky-300/25 overflow-hidden">
              <div
                className="h-full transition-[width] duration-150 bg-sky-400"
                style={{ width: `${armorPct}%` }}
              />
            </div>

            {/* Health bar */}
            <div className="flex justify-between text-xs font-mono-num text-white mt-1.5 mb-1">
              <span className="font-semibold">Health</span>
              <span>
                {hud.health}/{hud.maxHealth}
              </span>
            </div>
            <div className="w-full h-2.5 rounded bg-slate-900 border border-white/20 overflow-hidden">
              <div
                className="h-full transition-[width] duration-150"
                style={{ width: `${healthPct}%`, backgroundColor: healthColor }}
              />
            </div>
          </div>

          {/* Quick Action Buttons: Medkit [H] & Repair [R] */}
          <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto mb-0.5">
            <button
              type="button"
              data-testid="hud-medkit-btn"
              onClick={() => engineRef.current?.useMedkit()}
              className={`inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-mono-num font-bold border transition-colors cursor-pointer ${
                hud.medkits > 0 && hud.health < hud.maxHealth
                  ? 'bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 border-emerald-200'
                  : 'bg-slate-950/80 hover:bg-slate-900 text-emerald-300 border-emerald-400/35'
              }`}
              title={`Use Medkit (+${MEDKIT_HEAL_AMOUNT} HP) [H]`}
            >
              <Heart className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>{touchControlsOn ? `Med: ${hud.medkits}` : `Medkit [H]: ${hud.medkits}`}</span>
            </button>
            <button
              type="button"
              data-testid="hud-repair-btn"
              onClick={() => engineRef.current?.repairAllWithR()}
              className={`inline-flex items-center gap-1 px-2 py-1 sm:px-2.5 rounded-md text-[11px] sm:text-xs font-mono-num font-bold border transition-colors cursor-pointer ${
                hud.armorNeedsRepair || hud.turretsNeedRepair
                  ? 'bg-amber-500/95 hover:bg-amber-400 text-slate-950 border-amber-200 animate-pulse'
                  : 'bg-slate-950/80 hover:bg-slate-900 text-sky-200 border-sky-400/35'
              }`}
              title="Repair Armor & Turrets [R]"
            >
              <Wrench className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
              <span>
                {touchControlsOn ? 'Repair' : 'Repair [R]'}
                {hud.totalRepairCostR > 0 ? ` · ${hud.totalRepairCostR.toLocaleString()}` : ''}
              </span>
            </button>
          </div>

          {!touchControlsOn && (
            <div className="px-3 py-1 rounded-md bg-slate-950/75 border border-white/10 text-xs text-slate-100 text-center">
              P Modes · U Upgrades · G Admin · WASD Move · Space Jump · C Slide · Q Skill · H Medkit · R Repair · Click Throw · F Storm · E/B Talk
            </div>
          )}
        </div>
      )}

      {/* Multi-Touch Virtual Joystick & Action Buttons for Mobile */}
      {showPlayHud && touchControlsOn && hud && (
        <MobileControls hud={hud} engine={engineRef.current} />
      )}

      {/* Main / Wave Difficulty Menu */}
      {hud && hud.menuOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="w-full max-w-md rounded-xl bg-slate-950/92 border border-white/15 p-6 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 mb-2">
              <h1 className="font-display text-3xl font-bold tracking-wide text-white">
                Blade Arena 3D
              </h1>
              <button
                type="button"
                onClick={() => engineRef.current?.closeMenu()}
                className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                title="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-300 mb-5">{hud.menuTitle}</p>

            <div className="flex flex-col gap-2.5 mb-5" data-testid="modes-grid">
              {GAME_MODE_ORDER.map((modeId: GameModeId) => {
                const m = GAME_MODES[modeId];
                return (
                  <button
                    key={modeId}
                    type="button"
                    data-testid={`mode-btn-${modeId}`}
                    onClick={() => engineRef.current?.startMode(modeId)}
                    className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 border text-left transition-all cursor-pointer group"
                    style={{ borderColor: `${m.accent}66` }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="font-display text-lg font-bold leading-tight"
                          style={{ color: m.accent }}
                        >
                          {m.name}
                        </span>
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono-num border"
                          style={{
                            color: m.accent,
                            borderColor: `${m.accent}55`,
                            backgroundColor: `${m.accent}18`,
                          }}
                        >
                          {m.badge}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-200 mt-0.5">
                        {m.tagline}
                      </div>
                      <div className="text-[11px] text-slate-400 leading-tight mt-0.5">
                        {m.detail}
                      </div>
                    </div>
                    <Play
                      className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
                      style={{ color: m.accent }}
                    />
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => engineRef.current?.openShop()}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                <span>Upgrades</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLockerInitialTab('loadout');
                  engineRef.current?.openLocker();
                }}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-purple-600/90 hover:bg-purple-500 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                <Shirt className="w-4 h-4" />
                <span>My Skin</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLockerInitialTab('chests');
                  engineRef.current?.openLocker();
                }}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-amber-300 transition-colors cursor-pointer"
              >
                <Package className="w-4 h-4" />
                <span>Locker ({hud.save.crates.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.stopWave();
                  engineRef.current?.closeMenu();
                }}
                className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
              >
                Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Incoming Friend Duel Proposal Banner */}
      {pendingDuelInvite && (
        <div
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 rounded-xl bg-slate-950/96 border-2 border-sky-400 px-5 py-3 shadow-2xl flex flex-wrap items-center gap-3 text-white"
          data-testid="duel-invite-banner"
        >
          <Swords className="w-5 h-5 text-sky-400 shrink-0" />
          <div className="text-sm font-semibold">
            <span className="text-sky-300">{pendingDuelInvite.fromName}</span> proposed a Duel in the Sky Arena!
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const friend = pendingDuelInvite.fromName;
                setPendingDuelInvite(null);
                setRoomsOpen(false);
                engineRef.current?.startMode('duel', 1, friend);
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              Accept Duel
            </button>
            <button
              type="button"
              onClick={() => setPendingDuelInvite(null)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {/* Crates & Locker Modal */}
      {hud && hud.lockerOpen && (
        <LockerModal
          hud={hud}
          engine={engineRef.current}
          initialTab={lockerInitialTab}
        />
      )}

      {/* Dynamic Skill Activation Cutscene Overlay */}
      <SkillCutsceneOverlay cutscene={hud?.skillCutscene ?? null} />

      {/* Special Ability Roll Cutscene Overlay */}
      <SkillRollCutsceneOverlay
        roll={hud?.lastRolledSkill ?? null}
        onClose={() => engineRef.current?.clearSkillRollCutscene()}
        onPreviewSkill={(id) => engineRef.current?.previewSkillCutscene(id)}
      />

      {/* Chest Unboxing Cutscene Overlay with 1-in-X Odds */}
      {hud?.lastUnboxedKnife?.showCutscene && (
        <ChestCutsceneOverlay
          unbox={hud.lastUnboxedKnife}
          onClose={() => engineRef.current?.clearChestCutscene()}
        />
      )}

      {/* Upgrades & Repair Shop Modal */}
      {hud && hud.shopOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-2 sm:p-4">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto locker-scroll rounded-xl bg-slate-950/94 border border-white/15 p-4 sm:p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
              <div>
                <h2 className="font-display text-2xl font-bold tracking-wide">Upgrades & Repair</h2>
                <p className="text-xs text-amber-300 font-mono-num">
                  Balance: {hud.coins.toLocaleString()} coins
                  {hud.waveNumber > 0 ? ` · Wave ${hud.waveNumber}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.closeShop()}
                className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                title="Close shop"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {hud.shopMessage && (
              <div className="mt-3 px-3 py-2 rounded-lg bg-slate-900 border border-sky-400/35 text-sm text-sky-200 font-medium">
                {hud.shopMessage}
              </div>
            )}

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Armor Upgrade Card */}
              <div className="flex flex-col justify-between rounded-lg bg-slate-900 border border-sky-400/25 p-4 gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sky-300 mb-1">
                    <Shield className="w-4 h-4 shrink-0" />
                    <h3 className="font-display text-lg font-bold leading-tight">
                      Armor Lv.{hud.armorLevel}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 font-mono-num mb-2">
                    Durability: {hud.armorHp} / {hud.armorMax}
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Absorbs enemy hits first. Next level increases max armor to{' '}
                    <span className="text-sky-200 font-mono-num">{nextArmorMax}</span> and refills it.
                    Infinite upgrades.
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={hud.coins < armorUpgradeCost}
                    onClick={() => engineRef.current?.buyOrUpgradeArmor(1)}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm font-bold font-mono-num transition-colors ${
                      hud.coins >= armorUpgradeCost
                        ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {hud.armorLevel === 0
                      ? `Buy Lv.1 · ${armorUpgradeCost.toLocaleString()}`
                      : `Upgrade Lv.${(hud.armorLevel + 1).toLocaleString()} · ${armorUpgradeCost.toLocaleString()}`}
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[10, 100].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => engineRef.current?.buyOrUpgradeArmor(n)}
                        className="px-2 py-1.5 rounded bg-slate-800 hover:bg-sky-700 border border-sky-400/25 text-xs font-bold font-mono-num text-sky-200 cursor-pointer transition-colors"
                      >
                        +{n} Lv
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Repair & Heal Card */}
              <div className="flex flex-col justify-between rounded-lg bg-slate-900 border border-emerald-400/25 p-4 gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-300 mb-1">
                    <Wrench className="w-4 h-4 shrink-0" />
                    <h3 className="font-display text-lg font-bold leading-tight">Repair & Heal</h3>
                  </div>
                  <p className="text-xs text-slate-300 font-mono-num mb-1">
                    HP: {hud.health} / {hud.maxHealth}
                  </p>
                  <p className="text-xs text-slate-300 font-mono-num mb-2">
                    Armor: {hud.armorHp} / {hud.armorMax}
                  </p>
                  <p className="text-xs text-slate-300 font-mono-num mb-2">
                    Medkits: {hud.medkits} / {MAX_MEDKITS} (+{MEDKIT_HEAL_AMOUNT} HP each)
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Press <span className="text-amber-300 font-semibold">[R]</span> anytime to repair armor & turrets, or <span className="text-emerald-300 font-semibold">[H]</span> to use a medkit. Auto-repair triggers automatically at 0 HP if you have coins.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={hud.medkits >= MAX_MEDKITS || hud.coins < MEDKIT_COST}
                    onClick={() => engineRef.current?.buyMedkit()}
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold font-mono-num transition-colors ${
                      hud.medkits < MAX_MEDKITS && hud.coins >= MEDKIT_COST
                        ? 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>
                      {hud.medkits >= MAX_MEDKITS
                        ? 'Medkit Pouch Full'
                        : `Buy Medkit · ${MEDKIT_COST.toLocaleString()}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={hud.medkits <= 0 || hud.health >= hud.maxHealth}
                    onClick={() => engineRef.current?.useMedkit()}
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold font-mono-num transition-colors ${
                      hud.medkits > 0 && hud.health < hud.maxHealth
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>Use Medkit [H] ({hud.medkits} left)</span>
                  </button>
                  <button
                    type="button"
                    disabled={hud.armorLevel === 0 || armorRepairCost === 0 || hud.coins < armorRepairCost}
                    onClick={() => engineRef.current?.repairArmor()}
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold font-mono-num transition-colors ${
                      hud.armorLevel > 0 && armorRepairCost > 0 && hud.coins >= armorRepairCost
                        ? 'bg-sky-600 hover:bg-sky-500 text-white cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>
                      {hud.armorLevel === 0
                        ? 'No Armor Owned'
                        : armorRepairCost === 0
                          ? 'Armor Full'
                          : `Repair Armor [R] · ${armorRepairCost.toLocaleString()}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={hud.health >= hud.maxHealth || hud.coins < HEAL_HP_COST}
                    onClick={() => engineRef.current?.healPlayer()}
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold font-mono-num transition-colors ${
                      hud.health < hud.maxHealth && hud.coins >= HEAL_HP_COST
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Heart className="w-3.5 h-3.5" />
                    <span>
                      {hud.health >= hud.maxHealth
                        ? 'HP Full'
                        : `Heal HP · ${HEAL_HP_COST.toLocaleString()}`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Damage Upgrade Card */}
              <div className="flex flex-col justify-between rounded-lg bg-slate-900 border border-amber-400/25 p-4 gap-3">
                <div>
                  <div className="flex items-center gap-2 text-amber-300 mb-1">
                    <Sword className="w-4 h-4 shrink-0" />
                    <h3 className="font-display text-lg font-bold leading-tight">
                      Damage Lv.{hud.damageLevel}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 font-mono-num mb-1">
                    {knifeName(hud.save.equippedKnife)}: {currentKnifeDmg} →{' '}
                    <span className="text-amber-300">{nextKnifeDmg}</span>
                  </p>
                  <p className="text-xs text-slate-300 font-mono-num mb-2">
                    Storm [F]: {currentStormDmg} →{' '}
                    <span className="text-amber-300">{nextStormDmg}</span>
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Scales thrown knife and Knife Storm damage for stronger endless waves.
                    Infinite upgrades.
                  </p>
                </div>
                <div className="flex flex-col gap-1.5">
                  <button
                    type="button"
                    disabled={hud.coins < damageUpgradeCost}
                    onClick={() => engineRef.current?.upgradeDamage(1)}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm font-bold font-mono-num transition-colors ${
                      hud.coins >= damageUpgradeCost
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Upgrade Lv.{(hud.damageLevel + 1).toLocaleString()} · {damageUpgradeCost.toLocaleString()}
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[10, 100].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => engineRef.current?.upgradeDamage(n)}
                        className="px-2 py-1.5 rounded bg-slate-800 hover:bg-amber-700 border border-amber-400/25 text-xs font-bold font-mono-num text-amber-200 cursor-pointer transition-colors"
                      >
                        +{n} Lv
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Defense Guns Upgrade Card */}
              <div className="flex flex-col justify-between rounded-lg bg-slate-900 border border-rose-400/25 p-4 gap-3">
                <div>
                  <div className="flex items-center gap-2 text-rose-300 mb-1">
                    <Crosshair className="w-4 h-4 shrink-0" />
                    <h3 className="font-display text-lg font-bold leading-tight">
                      Guns Lv.{hud.gunLevel}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-300 font-mono-num mb-1">
                    Online:{' '}
                    <span className={hud.gunsAlive < hud.gunsTotal ? 'text-rose-300' : 'text-emerald-300'}>
                      {hud.gunsAlive}/{hud.gunsTotal}
                    </span>{' '}
                    · {currentGunRange}m range
                  </p>
                  <p className="text-xs text-slate-300 font-mono-num mb-2">
                    Dmg: {currentGunDmg} → <span className="text-rose-300">{nextGunDmg}</span> · {currentGunRate}/s → {nextGunRate}/s
                  </p>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Enemies can damage and destroy guns. Press <span className="text-amber-300 font-semibold">[R]</span> to repair all armor & guns. Auto-repair activates at 0 HP if you have coins.
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    disabled={hud.gunsRepairCost === 0 || hud.coins < hud.gunsRepairCost}
                    onClick={() => engineRef.current?.repairAllGuns()}
                    className={`w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold font-mono-num transition-colors ${
                      hud.gunsRepairCost > 0 && hud.coins >= hud.gunsRepairCost
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>
                      {hud.gunsRepairCost === 0
                        ? 'All Guns Full'
                        : `Repair Guns [R] · ${hud.gunsRepairCost.toLocaleString()}`}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={hud.coins < gunUpgradeCost}
                    onClick={() => engineRef.current?.upgradeGuns(1)}
                    className={`w-full px-3 py-2.5 rounded-lg text-sm font-bold font-mono-num transition-colors ${
                      hud.coins >= gunUpgradeCost
                        ? 'bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    Upgrade Lv.{(hud.gunLevel + 1).toLocaleString()} · {gunUpgradeCost.toLocaleString()}
                  </button>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[10, 100].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => engineRef.current?.upgradeGuns(n)}
                        className="px-2 py-1.5 rounded bg-slate-800 hover:bg-rose-700 border border-rose-400/25 text-xs font-bold font-mono-num text-rose-200 cursor-pointer transition-colors"
                      >
                        +{n} Lv
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-white/10 flex justify-end">
              <button
                type="button"
                onClick={() => engineRef.current?.closeShop()}
                className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                Close [U]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Access Modal */}
      {hud && hud.adminOpen && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl bg-slate-950/96 border border-violet-400/40 p-6 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-6 h-6 text-violet-400 shrink-0" />
                <div>
                  <h2 className="font-display text-2xl font-bold tracking-wide text-violet-200">
                    {hud.isSuperAdmin ? 'Owner Admin Access' : 'Co-Admin Commands (Not Owner)'}
                  </h2>
                  <p className="text-xs text-slate-300 font-mono-num">
                    {hud.coins.toLocaleString()} coins · {hud.save.crates.length} crates · Skill:{' '}
                    {hud.equippedAbility
                      ? `${ABILITIES[hud.equippedAbility].name} (${hud.abilityUsesLeft}/${hud.abilityMaxUses})`
                      : 'None'}
                    {!hud.isSuperAdmin && ` · ${hud.adminPermissions.length} command(s) enabled`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.closeAdmin()}
                className="p-1.5 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
                title="Close admin panel"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {hud.adminMessage && (
              <div className="mt-3 px-3 py-2 rounded-lg bg-violet-950/70 border border-violet-400/35 text-sm text-violet-100 font-medium">
                {hud.adminMessage}
              </div>
            )}

            <div className="locker-scroll overflow-y-auto mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 pr-1">
              {/* Coins & Crates */}
              {(hasCmd('coins') || hasCmd('crates')) && (
                <div className="rounded-lg bg-slate-900 border border-amber-400/25 p-4 flex flex-col gap-3">
                  {hasCmd('coins') && (
                    <>
                      <h3 className="font-display text-lg font-bold text-amber-300">Coins</h3>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { label: '+10K', val: 10_000 },
                          { label: '+10M', val: 10_000_000 },
                          { label: '+1B', val: 1_000_000_000 },
                        ].map((item) => (
                          <button
                            key={item.label}
                            type="button"
                            onClick={() => engineRef.current?.adminAddCoins(item.val)}
                            className="px-2 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold font-mono-num cursor-pointer transition-colors"
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          max={1000000000000000}
                          value={adminCoinsInput}
                          onChange={(e) => setAdminCoinsInput(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-sm font-mono-num text-white focus:outline-none focus:border-amber-400"
                          placeholder="Custom coins"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = Number(adminCoinsInput);
                            if (Number.isFinite(val) && val > 0) {
                              engineRef.current?.adminAddCoins(val);
                            }
                          }}
                          className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          Add
                        </button>
                      </div>
                    </>
                  )}

                  {hasCmd('crates') && (
                    <>
                      <h3 className={`font-display text-lg font-bold text-sky-300 ${hasCmd('coins') ? 'pt-2 border-t border-white/10' : ''}`}>
                        Crates
                      </h3>
                      <div className="grid grid-cols-3 gap-2">
                        {RARITY_NAMES.map((name, idx) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() => engineRef.current?.adminGiveCrate(idx)}
                            className="px-2 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold cursor-pointer transition-colors"
                            style={{ color: RARITY_COLORS[idx] }}
                          >
                            +1 {name}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => engineRef.current?.adminGiveRandomCrates(5)}
                          className="px-2 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer transition-colors"
                        >
                          +5 Random
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Skills (10 Uses Each) */}
              {hasCmd('skills') && (
                <div className="rounded-lg bg-slate-900 border border-violet-400/25 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold text-violet-300">Skills (10 Uses)</h3>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.rollSkill(true)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold cursor-pointer"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      <span>Free Roll</span>
                    </button>
                  </div>
                  <div className="locker-scroll overflow-y-auto max-h-52 grid grid-cols-2 gap-2 pr-1">
                    {(Object.keys(ABILITIES) as AbilityId[]).map((abId) => {
                      const def = ABILITIES[abId];
                      const uses = hud.save.abilityUses[abId] ?? 0;
                      return (
                        <button
                          key={abId}
                          type="button"
                          onClick={() => engineRef.current?.adminGiveAbility(abId)}
                          className="px-2.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-left cursor-pointer transition-colors"
                        >
                          <div className="text-xs font-bold text-white flex justify-between gap-1">
                            <span className="truncate">{def.name}</span>
                            <span className="font-mono-num text-amber-300 shrink-0">{uses}/10</span>
                          </div>
                          <div className="text-[10px] font-mono-num truncate" style={{ color: RARITY_COLORS[def.rarity] }}>
                            {RARITY_NAMES[def.rarity]} · {def.cooldown}s
                          </div>
                          <div className="text-[10px] text-slate-400 leading-tight truncate">
                            {def.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.adminRefillCurrentAbility()}
                    className="w-full px-3 py-2 rounded-lg bg-violet-700 hover:bg-violet-600 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Refill Equipped Skill to 10/10 Uses
                  </button>
                </div>
              )}

              {/* Weapon Skins */}
              {hasCmd('weapons') && (
                <div className="rounded-lg bg-slate-900 border border-rose-400/25 p-4 flex flex-col gap-3">
                  <h3 className="font-display text-lg font-bold text-rose-300">Weapon Skins</h3>
                  <div className="grid grid-cols-2 gap-1.5">
                    {[
                      { label: 'Rainbow Fade Karambit', type: 2, skin: 47, color: '#e879f9' },
                      { label: 'Poison Punch Dagger', type: 1, skin: 12, color: '#a3e635' },
                      { label: 'Venom Hydra Karambit', type: 2, skin: 58, color: '#4ade80' },
                      { label: 'Galaxy Rift Butterfly', type: 3, skin: 60, color: '#38bdf8' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setAdminKnifeType(preset.type);
                          setAdminKnifeSkin(preset.skin);
                          engineRef.current?.adminGiveKnifeSkin(preset.type, preset.skin);
                        }}
                        className="px-2 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-bold cursor-pointer transition-colors truncate"
                        style={{ color: preset.color }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={adminKnifeSkin}
                      onChange={(e) => setAdminKnifeSkin(Number(e.target.value))}
                      className="px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-rose-400"
                    >
                      {SKINS.map((s, idx) => (
                        <option key={s.name} value={idx}>
                          {s.name} ({RARITY_NAMES[s.rarity]})
                        </option>
                      ))}
                    </select>
                    <select
                      value={adminKnifeType}
                      onChange={(e) => setAdminKnifeType(Number(e.target.value))}
                      className="px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-rose-400"
                    >
                      {KNIFE_TYPES.map((t, idx) => (
                        <option key={t.name} value={idx}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.adminGiveKnifeSkin(adminKnifeType, adminKnifeSkin)}
                      className="flex-1 px-3 py-2 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold cursor-pointer transition-colors truncate"
                    >
                      Equip {knifeName({ type: adminKnifeType, skin: adminKnifeSkin })}
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.adminUnlockAllKnives()}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-rose-200 cursor-pointer transition-colors shrink-0"
                    >
                      Unlock All
                    </button>
                  </div>
                </div>
              )}

              {/* Character Skins */}
              {hasCmd('characters') && (
                <div className="rounded-lg bg-slate-900 border border-emerald-400/25 p-4 flex flex-col gap-3">
                  <h3 className="font-display text-lg font-bold text-emerald-300">Character Skins</h3>
                  <select
                    value={adminCharName}
                    onChange={(e) => setAdminCharName(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
                  >
                    {CHARACTERS.map((ch) => (
                      <option key={ch.name} value={ch.name}>
                        {ch.name} ({RARITY_NAMES[ch.rarity]})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => engineRef.current?.adminGiveCharacter(adminCharName)}
                      className="flex-1 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
                    >
                      Grant &amp; Equip Skin
                    </button>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.adminUnlockAllCharacters()}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-emerald-200 cursor-pointer transition-colors"
                    >
                      Unlock All
                    </button>
                  </div>
                </div>
              )}

              {/* Levels & Waves (20,000+ / Infinite) */}
              {(hasCmd('levels') || hasCmd('waves')) && (
                <div className="md:col-span-2 rounded-lg bg-slate-900 border border-sky-400/30 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  {hasCmd('levels') && (
                    <div className="flex flex-col gap-2.5">
                      <h3 className="font-display text-lg font-bold text-sky-300">
                        Set Upgrade Levels (20,000+ / ∞)
                      </h3>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          value={adminLevelInput}
                          onChange={(e) => setAdminLevelInput(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-sm font-mono-num text-white focus:outline-none focus:border-sky-400"
                          placeholder="Level (e.g. 20000)"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setAdminLevelInput('20000');
                            engineRef.current?.adminSetLevels('all', 20000);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold font-mono-num cursor-pointer"
                        >
                          All → 20,000
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(
                          [
                            { key: 'armor', label: 'Armor' },
                            { key: 'damage', label: 'Damage' },
                            { key: 'guns', label: 'Guns' },
                            { key: 'all', label: 'Set All' },
                          ] as const
                        ).map((btn) => (
                          <button
                            key={btn.key}
                            type="button"
                            onClick={() => {
                              const lv = Number(adminLevelInput);
                              if (Number.isFinite(lv) && lv >= 1) {
                                engineRef.current?.adminSetLevels(btn.key, lv);
                              }
                            }}
                            className="px-2 py-2 rounded-lg bg-slate-800 hover:bg-sky-700 border border-sky-400/25 text-xs font-bold text-sky-100 cursor-pointer transition-colors"
                          >
                            {btn.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {hasCmd('waves') && (
                    <div className="flex flex-col gap-2.5">
                      <h3 className="font-display text-lg font-bold text-amber-300">
                        Jump to Wave (20,000+ / ∞)
                      </h3>
                      <div className="flex gap-2">
                        <select
                          value={adminWaveDiff}
                          onChange={(e) => setAdminWaveDiff(e.target.value as DifficultyId)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                        >
                          <option value="Normal">Wave</option>
                          <option value="Hard">Duel / Blitz</option>
                          <option value="Impossible">Boss Rush</option>
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={1000000}
                          value={adminWaveInput}
                          onChange={(e) => setAdminWaveInput(e.target.value)}
                          className="flex-1 px-3 py-1.5 rounded-lg bg-slate-950 border border-white/15 text-sm font-mono-num text-white focus:outline-none focus:border-amber-400"
                          placeholder="Wave (e.g. 20000)"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const w = Number(adminWaveInput);
                            if (Number.isFinite(w) && w >= 1) {
                              engineRef.current?.adminStartWave(w, adminWaveDiff);
                            }
                          }}
                          className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer transition-colors"
                        >
                          Jump to Wave
                        </button>
                        <button
                          type="button"
                          onClick={() => engineRef.current?.adminStartWave(20000, adminWaveDiff)}
                          className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-amber-700 border border-amber-400/25 text-xs font-bold font-mono-num text-amber-200 cursor-pointer transition-colors"
                        >
                          Start Wave 20,000
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Owner-Only: Granular Co-Admin Commands + Remove / Ban ID */}
              {hud.isSuperAdmin && (
                <>
                  <div className="md:col-span-2 rounded-lg bg-slate-900 border border-violet-400/45 p-4 flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-violet-300">
                        Manage Co-Admin Commands (Owner Only: {OWNER_EMAIL})
                      </h3>
                      <span className="text-[11px] font-mono-num text-violet-200/80">
                        Granted users are NOT owners — you can edit, remove, or ban them anytime.
                      </span>
                    </div>
                    {adminManageMsg && (
                      <div className="px-3 py-1.5 rounded bg-slate-950 border border-violet-400/30 text-xs text-violet-100">
                        {adminManageMsg}
                      </div>
                    )}
                    <div className="flex flex-col gap-2 p-3 rounded-lg bg-slate-950/70 border border-white/10">
                      <div className="flex gap-2">
                        <input
                          type="email"
                          value={adminGrantEmail}
                          onChange={(e) => setAdminGrantEmail(e.target.value)}
                          placeholder="Enter friend's Google email"
                          className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-violet-400"
                        />
                        <button
                          type="button"
                          onClick={handleGrantAdmin}
                          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-violet-500 hover:bg-violet-400 text-slate-950 text-xs font-bold cursor-pointer transition-colors shrink-0"
                        >
                          <UserPlus className="w-4 h-4" />
                          <span>Grant Selected</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ADMIN_COMMANDS.map((cmd) => {
                          const checked = adminGrantPerms.includes(cmd.id);
                          return (
                            <button
                              key={cmd.id}
                              type="button"
                              onClick={() => toggleNewGrantPerm(cmd.id)}
                              className={`px-2.5 py-1 rounded text-xs font-medium border cursor-pointer transition-colors ${
                                checked
                                  ? 'bg-violet-600 border-violet-300 text-white'
                                  : 'bg-slate-900 border-white/15 text-slate-400 hover:text-white'
                              }`}
                              title={cmd.desc}
                            >
                              {checked ? '✓ ' : ''}{cmd.label}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          onClick={() => setAdminGrantPerms(ADMIN_COMMANDS.map((c) => c.id))}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-amber-300 cursor-pointer"
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminGrantPerms([])}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-300 cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2">
                      {adminGrants.length === 0 ? (
                        <div className="text-xs text-slate-400">
                          Only you ({OWNER_EMAIL}) currently have access.
                        </div>
                      ) : (
                        adminGrants.map((g) => (
                          <div
                            key={g.emailKey}
                            className="flex flex-col gap-2 p-3 rounded-lg bg-slate-950 border border-violet-400/30"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-sm font-semibold text-violet-100 truncate">
                                  {g.email}
                                </span>
                                <span className="text-[10px] font-mono-num uppercase text-amber-300">
                                  Co-Admin (Not Owner)
                                </span>
                              </div>
                              <div className="flex gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleRevokeAdmin(g.emailKey, g.email)}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-rose-700 text-rose-200 text-xs font-bold cursor-pointer"
                                  title="Remove command access"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Remove</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleBanTarget(g.email, 'Banned by owner', 'email')}
                                  className="flex items-center gap-1 px-2.5 py-1 rounded bg-red-900 hover:bg-red-700 border border-red-400/40 text-red-100 text-xs font-bold cursor-pointer"
                                  title="Remove access and ban this email"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Ban ID</span>
                                </button>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {ADMIN_COMMANDS.map((cmd) => {
                                const on = g.permissions.includes(cmd.id);
                                return (
                                  <button
                                    key={cmd.id}
                                    type="button"
                                    onClick={() => handleToggleExistingPerm(g, cmd.id)}
                                    className={`px-2 py-0.5 rounded text-[11px] font-medium border cursor-pointer transition-colors ${
                                      on
                                        ? 'bg-emerald-600/85 border-emerald-300/70 text-white'
                                        : 'bg-slate-900 border-white/10 text-slate-500 hover:text-slate-200'
                                    }`}
                                    title={cmd.desc}
                                  >
                                    {on ? '✓ ' : ''}{cmd.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Owner-Only: Banned IDs / Emails */}
                  <div className="md:col-span-2 rounded-lg bg-slate-900 border border-red-500/40 p-4 flex flex-col gap-3">
                    <h3 className="font-display text-lg font-bold text-red-300 flex items-center gap-2">
                      <Ban className="w-5 h-5" />
                      <span>Banned Player IDs &amp; Emails (Owner Only)</span>
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={banTargetInput}
                        onChange={(e) => setBanTargetInput(e.target.value)}
                        placeholder="Player ID (UID) or email"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-red-400"
                      />
                      <input
                        type="text"
                        maxLength={160}
                        value={banReasonInput}
                        onChange={(e) => setBanReasonInput(e.target.value)}
                        placeholder="Reason (optional)"
                        className="px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-red-400"
                      />
                      <button
                        type="button"
                        onClick={() => handleBanTarget()}
                        className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        <Ban className="w-4 h-4" />
                        <span>Ban ID / Email</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {bansList.length === 0 ? (
                        <div className="text-xs text-slate-400">No banned IDs yet.</div>
                      ) : (
                        bansList.map((b) => (
                          <div
                            key={b.banKey}
                            className="flex items-center gap-2 px-3 py-1.5 rounded bg-red-950/60 border border-red-400/35 text-xs text-red-100"
                          >
                            <span className="font-mono-num uppercase text-red-300">{b.targetType}:</span>
                            <span className="font-medium">{b.targetValue}</span>
                            {b.reason && <span className="text-red-200/70">({b.reason})</span>}
                            <button
                              type="button"
                              onClick={() => handleUnban(b.banKey, b.targetValue)}
                              className="ml-1 px-2 py-0.5 rounded bg-slate-900 hover:bg-emerald-700 text-emerald-300 text-[11px] font-bold cursor-pointer"
                            >
                              Unban
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="pt-4 mt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                {hasCmd('repair') && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.adminFullRepairAndHeal()}
                    className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white cursor-pointer transition-colors"
                  >
                    Full Heal + Armor + Guns
                  </button>
                )}
                {hasCmd('unlockAll') && (
                  <button
                    type="button"
                    onClick={() => engineRef.current?.adminUnlockAll()}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-slate-950 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Unlock Everything</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => engineRef.current?.closeAdmin()}
                className="px-5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                Close [G]
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Banned User Lockout Screen */}
      {isBanned && authUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-6 text-center text-white">
          <div className="max-w-md rounded-xl border border-red-500/50 bg-slate-900 p-6 shadow-2xl flex flex-col items-center gap-3">
            <Ban className="w-12 h-12 text-red-400" />
            <h1 className="font-display text-2xl font-bold text-red-300">Account Banned</h1>
            <p className="text-sm text-slate-300">
              Your account ({authUser.email}) has been banned by the game owner.
              {banReason ? ` Reason: ${banReason}` : ''}
            </p>
            <p className="text-xs font-mono-num text-slate-400">Player ID: {authUser.uid}</p>
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-2 px-5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-bold text-sm cursor-pointer transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      )}

      {/* Multiplayer Rooms Modal */}
      {hud && roomsOpen && !isBanned && (
        <RoomsModal
          user={authUser}
          coins={hud.coins}
          activeRoom={activeRoom}
          myStatus={myMemberStatus}
          members={roomMembers}
          worldwideRooms={worldwideRooms}
          busy={roomsBusy}
          message={roomsMessage}
          onClose={() => setRoomsOpen(false)}
          onSignIn={handleSignIn}
          onRefreshWorldwide={handleRefreshWorldwide}
          onCreateRoom={handleCreateRoom}
          onJoinCode={handleJoinRoom}
          onApproveMember={handleApproveMember}
          onRejectOrKick={handleRejectOrKick}
          onLeaveRoom={handleLeaveRoom}
          onCloseRoom={handleCloseRoom}
          isAdmin={canModRoomsNow}
          isOwner={Boolean(hud.isSuperAdmin)}
          onBanUser={handleQuickBanFromRoom}
          onProposeDuel={(targetUid, targetName) => {
            setRoomsMessage(`Duel proposal sent to ${targetName}! Entering Sky Duel Arena...`);
            setPendingDuelInvite(null);
            try {
              const ch = new BroadcastChannel('blade_arena_duels');
              ch.postMessage({
                type: 'duel_challenge',
                fromUid: authUser?.uid ?? 'local',
                fromName: authUser?.displayName ?? authUser?.email ?? 'Friend',
                toUid: targetUid,
                toName: targetName,
              });
              ch.close();
            } catch {
              // Ignore BroadcastChannel errors
            }
            setRoomsOpen(false);
            engineRef.current?.startMode('duel', 1, targetName);
          }}
        />
      )}
    </div>
  );
}
