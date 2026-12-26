import { useEffect, useMemo, useState } from 'react';
import type { Go } from '../App';
import type { Challenge, ChallengeRankRow, LeaderRow, PersonLite } from '../types';
import { Badge, Btn, Card, Empty, Field, Icon, Notice, PageHeader, SectionTitle, Stat, Tabs, inputCls } from '../components/ui';
import { addDays, dayKey } from '../lib/analytics';
import {
  ApiError, createChallenge, fetchChallengeDetail, fetchLeaderboard, friendAction, friendSummary, hasFeature, isPro, joinChallenge, searchUsers, toast, useApp,
} from '../lib/store';
import { qrMatrix } from '../lib/qr';

type Tab = 'friends' | 'leaderboard' | 'challenges';
type Detail = { challenge: Challenge; rankings: ChallengeRankRow[]; scoring: string };

const TYPE_LABELS: Record<Challenge['type'], string> = {
  consistency: 'Consistency', workouts: 'Workout count', strength_pct: 'Strength progress %', muscle_coverage: 'Muscle coverage', routine: 'Shared routine',
};
const TYPE_HINT: Record<Challenge['type'], string> = {
  consistency: 'Score = completed sessions ÷ planned sessions from your profile, capped at 100.',
  workouts: 'Score = completed sessions ÷ challenge target, capped at 100.',
  strength_pct: 'Score = 50 + 2 × average estimated 1RM improvement %. Only your own progress counts.',
  muscle_coverage: 'Score = percentage of 11 major muscle groups trained with at least one completed set.',
  routine: 'Score = percentage of shared routine exercises completed at least once.',
};

function relation(p: PersonLite, s: ReturnType<typeof useApp>): 'friend' | 'incoming' | 'outgoing' | 'blocked' | 'none' {
  if (s.friends.some((x) => x.id === p.id)) return 'friend';
  if (s.incoming.some((x) => x.id === p.id)) return 'incoming';
  if (s.outgoing.some((x) => x.id === p.id)) return 'outgoing';
  if (s.blocked.some((x) => x.id === p.id)) return 'blocked';
  return 'none';
}

export default function GymBroScreen({ go, challengeId, initialTab = 'friends' }: { go: Go; challengeId?: string | null; initialTab?: Tab }) {
  const s = useApp();
  const [tab, setTab] = useState<Tab>(initialTab === 'challenges' ? 'challenges' : initialTab);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<PersonLite[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [summary, setSummary] = useState<Record<string, { shareActivity: boolean; stats: { workouts28d: number; consistencyPct: number; improvementPct: number; coveragePct: number; prsCount: number } | null }>>({});
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [board, setBoard] = useState<{ rows: LeaderRow[]; scoring: string } | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [joinId, setJoinId] = useState('');
  const [cName, setCName] = useState('');
  const [cType, setCType] = useState<Challenge['type']>('consistency');
  const [cStart, setCStart] = useState(dayKey(new Date()));
  const [cEnd, setCEnd] = useState(dayKey(addDays(new Date(), 7)));
  const [cTarget, setCTarget] = useState('12');
  const [cDesc, setCDesc] = useState('');
  const [cPeople, setCPeople] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const pro = hasFeature('custom_challenges');
  const proPlan = isPro();
  const [showQr, setShowQr] = useState(false);
  const inviteUrl = s.invite?.code ? `${window.location.origin}/?invite=${encodeURIComponent(s.invite.code)}#/home` : '';
  const inviteText = `Join me on STRIVE, my fitness app. Use this link to connect as Gym Bros: ${inviteUrl}`;
  const buddyLimitReached = !proPlan && s.friends.length >= 1;
  const copyInvite = async () => {
    if (!inviteUrl) return;
    try { await navigator.clipboard.writeText(inviteUrl); toast('Invite link copied.'); }
    catch { toast('Could not copy. Select the link and copy it.'); }
  };
  const shareInvite = async () => {
    if (!inviteUrl || typeof navigator.share !== 'function') return;
    try { await navigator.share({ title: 'STRIVE', text: 'Join me on STRIVE as a Gym Bro.', url: inviteUrl }); }
    catch { /* share cancelled */ }
  };

  useEffect(() => {
    if (!challengeId) { setDetail(null); return; }
    let live = true;
    setDetail(null);
    fetchChallengeDetail(challengeId).then((d) => { if (live) setDetail(d); }).catch((err) => { if (live) toast(err instanceof Error ? err.message : 'Could not load the challenge.'); });
    return () => { live = false; };
  }, [challengeId]);

  useEffect(() => {
    if (tab !== 'leaderboard') return;
    let live = true;
    fetchLeaderboard(period).then((b) => { if (live) setBoard(b); }).catch((err) => { if (live) toast(err instanceof Error ? err.message : 'Could not load the leaderboard.'); });
    return () => { live = false; };
  }, [tab, period]);

  const run = async (key: string, fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(key);
    try { await fn(); if (okMsg) toast(okMsg); }
    catch (err) { toast(err instanceof ApiError || err instanceof Error ? err.message : 'Could not complete the action.'); }
    finally { setBusy(null); }
  };

  const doSearch = async () => {
    if (q.trim().length < 2) { toast('Enter at least 2 letters of a name or username.'); return; }
    setBusy('search');
    try { setResults(await searchUsers(q.trim())); } catch (err) { toast(err instanceof Error ? err.message : 'Search failed.'); }
    finally { setBusy(null); }
  };

  const loadSummary = (id: string) => run(`sum-${id}`, async () => {
    const res = await friendSummary(id);
    setSummary((cur) => ({ ...cur, [id]: { shareActivity: res.shareActivity, stats: res.stats } }));
  });

  const submitChallenge = async () => {
    if (!cName.trim()) { toast('Enter a challenge name.'); return; }
    setCreating(true);
    try {
      const id = await createChallenge({
        name: cName.trim(), type: pro ? cType : 'consistency',
        startDate: pro ? cStart : dayKey(new Date()), endDate: pro ? cEnd : dayKey(addDays(new Date(), 7)),
        targetWorkouts: pro ? Number(cTarget) || undefined : 6, description: cDesc.trim() || undefined,
        participantIds: pro ? cPeople : [],
      });
      setCName(''); setCDesc(''); setCPeople([]);
      toast('Challenge created.');
      go(`challenge/${id}`);
    } catch (err) { toast(err instanceof ApiError || err instanceof Error ? err.message : 'Could not create the challenge.'); }
    finally { setCreating(false); }
  };

  // ---------------- Challenge detail ----------------
  if (challengeId) {
    if (!detail) {
      return (
        <div className="space-y-4">
          <PageHeader title="Challenge" sub="Loading challenge and rankings…" action={<Btn variant="outline" onClick={() => go('challenges')}>Back</Btn>} />
          <div className="skeleton h-32 w-full" />
        </div>
      );
    }
    const c = detail.challenge;
    const joined = c.participants?.includes(s.user?.id ?? '') ?? detail.rankings.some((r) => r.isMe);
    return (
      <div className="space-y-4">
        <PageHeader title={c.name} sub={`${TYPE_LABELS[c.type]} · ${c.startDate} → ${c.endDate}`} action={<Btn variant="outline" onClick={() => go('challenges')}>All challenges</Btn>} />
        {c.description && <p className="text-sm text-silver">{c.description}</p>}
        <Notice tone="info"><strong>How scoring works:</strong> {detail.scoring || TYPE_HINT[c.type]} Absolute weights are never compared. A private challenge is visible only to its members.</Notice>
        {!joined && <Btn onClick={() => void run('join', () => joinChallenge(c.id), 'You joined the challenge.')} disabled={busy !== null}>Join challenge</Btn>}
        <Card>
          <SectionTitle>Rankings</SectionTitle>
          {detail.rankings.length === 0 ? <Empty title="No members yet" text="Invite a Gym Bro when you create a challenge." /> : (
            <div className="space-y-1.5">{detail.rankings.map((r, i) => (
              <div key={r.userId} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${r.isMe ? 'bg-lime/10' : 'bg-carbon'}`}>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="tnum w-5 shrink-0 font-bold text-steel">{i + 1}</span>
                  <div className="min-w-0"><p className="truncate font-semibold">{r.name} {r.isMe && <span className="text-lime">(you)</span>}</p><p className="truncate text-[10px] text-steel">@{r.username} · {r.workouts} workout(s) · consistency {r.consistencyPct}% · improvement {r.improvementPct}% · coverage {r.coveragePct}%</p></div>
                </div>
                <span className="tnum shrink-0 font-bold text-lime">{r.score}</span>
              </div>
            ))}</div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Gym Bro" sub="Friends, a fair leaderboard and private challenges. Only what you allow is shared. Body weight, photos, medical notes and nutrition stay private." />
      <Tabs<Tab> value={tab} onChange={setTab} items={[{ id: 'friends', label: `Friends${s.incoming.length ? ` (${s.incoming.length})` : ''}` }, { id: 'leaderboard', label: 'Leaderboard' }, { id: 'challenges', label: 'Challenges' }]} />

      {tab === 'friends' && (
        <div className="space-y-4">
          <Card>
            <SectionTitle action={proPlan ? undefined : <Badge tone="neutral">Free: 1 Gym Bro</Badge>}>Invite a Gym Bro</SectionTitle>
            <p className="text-xs leading-relaxed text-steel">Share this link or QR code. When a new person creates an account with it, STRIVE sends you a Gym Bro request automatically.</p>
            {inviteUrl ? (
              <>
                <div className="mt-2 flex gap-2">
                  <input readOnly className={inputCls} value={inviteUrl} aria-label="Invite link" onFocus={(e) => e.currentTarget.select()} />
                  <Btn variant="outline" className="px-3 text-xs" onClick={() => void copyInvite()}>Copy link</Btn>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <a className="rounded-xl bg-[#25D366] px-3.5 py-2 text-xs font-bold text-[#072a14] hover:brightness-95" href={`https://wa.me/?text=${encodeURIComponent(inviteText)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
                  <Btn variant="subtle" className="px-3 py-2 text-xs" onClick={() => setShowQr((v) => !v)}>{showQr ? 'Hide QR code' : 'Show QR code'}</Btn>
                  {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                    <Btn variant="outline" className="px-3 py-2 text-xs" onClick={() => void shareInvite()}>Share…</Btn>
                  )}
                </div>
                {showQr && (
                  <div className="mt-3 flex flex-col items-center gap-1.5 rounded-xl bg-carbon p-3">
                    <InviteQr text={inviteUrl} />
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-steel">Invite code · {s.invite?.code}</p>
                  </div>
                )}
              </>
            ) : <p className="mt-2 text-xs text-steel">Your invite link will appear here after your account loads.</p>}
            {!proPlan && <div className="mt-3"><Notice tone="info">STRIVE Free includes 1 Gym Bro and up to {s.entitlement.limits?.routines ?? 3} routines. STRIVE Pro unlocks unlimited Gym Bros and up to 7 routines.</Notice></div>}
          </Card>

          <Card>
            <SectionTitle>Find people</SectionTitle>
            <div className="flex gap-2">
              <input className={inputCls} placeholder="Username or name" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void doSearch(); }} aria-label="Search users" />
              <Btn onClick={() => void doSearch()} disabled={busy === 'search'} ariaLabel="Search"><Icon name="search" size={16} /></Btn>
            </div>
            {results !== null && (
              <div className="mt-3 space-y-1.5">
                {results.length === 0 && <p className="text-xs text-steel">No users found. Usernames are case-insensitive. Users who turned off profile visibility do not appear.</p>}
                {results.map((u) => {
                  const rel = relation(u, s);
                  return (
                    <div key={u.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                      <div><p className="font-semibold">{u.name}</p><p className="text-[10px] text-steel">@{u.username}</p></div>
                      {rel === 'none' && <Btn className="px-3 py-1.5 text-xs" disabled={busy !== null || buddyLimitReached} onClick={() => void run(`req-${u.id}`, () => friendAction('request', { userId: u.id }), 'Request sent.')}>Add Gym Bro</Btn>}
                      {rel === 'outgoing' && <Badge tone="neutral">Request pending</Badge>}
                      {rel === 'incoming' && <Btn className="px-3 py-1.5 text-xs" disabled={busy !== null || buddyLimitReached} onClick={() => void run(`acc-${u.id}`, () => friendAction('accept', { userId: u.id }), 'Request accepted.')}>Accept</Btn>}
                      {rel === 'friend' && <Badge tone="good">Gym Bros</Badge>}
                      {rel === 'blocked' && <Badge tone="bad">Blocked</Badge>}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {s.incoming.length > 0 && (
            <Card>
              <SectionTitle>Requests to you</SectionTitle>
              <div className="space-y-1.5">{s.incoming.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                  <div><p className="font-semibold">{u.name}</p><p className="text-[10px] text-steel">@{u.username}</p></div>
                  <div className="flex gap-1.5">
                    <Btn className="px-3 py-1.5 text-xs" disabled={busy !== null || buddyLimitReached} onClick={() => void run(`acc-${u.id}`, () => friendAction('accept', { userId: u.id }), 'Request accepted.')}>Accept</Btn>
                    <Btn variant="outline" className="px-3 py-1.5 text-xs" disabled={busy !== null} onClick={() => void run(`dec-${u.id}`, () => friendAction('decline', { userId: u.id }), 'Request declined.')}>Decline</Btn>
                  </div>
                </div>
              ))}</div>
            </Card>
          )}

          {s.outgoing.length > 0 && (
            <Card>
              <SectionTitle>Requests you sent</SectionTitle>
              <div className="space-y-1.5">{s.outgoing.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                  <div><p className="font-semibold">{u.name}</p><p className="text-[10px] text-steel">@{u.username} · waiting</p></div>
                  <Btn variant="outline" className="px-3 py-1.5 text-xs" disabled={busy !== null} onClick={() => void run(`rm-${u.id}`, () => friendAction('remove', { userId: u.id }), 'Request cancelled.')}>Cancel</Btn>
                </div>
              ))}</div>
            </Card>
          )}

          <Card>
            <SectionTitle>Your Gym Bros ({s.friends.length})</SectionTitle>
            {s.friends.length === 0 ? <Empty title="No Gym Bros yet" text="Search for a friend by username and send a request. You can share workouts, compare progress fairly and join challenges." /> : (
              <div className="space-y-2">{s.friends.map((u) => {
                const sm = summary[u.id];
                return (
                  <div key={u.id} className="rounded-xl bg-carbon p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div><p className="text-sm font-semibold">{u.name}</p><p className="text-[10px] text-steel">@{u.username}</p></div>
                      <div className="flex flex-wrap gap-1.5">
                        <Btn variant="subtle" className="px-3 py-1.5 text-xs" disabled={busy === `sum-${u.id}`} onClick={() => loadSummary(u.id)}>{busy === `sum-${u.id}` ? 'Loading…' : sm ? 'Refresh' : 'View progress'}</Btn>
                        <Btn variant="outline" className="px-3 py-1.5 text-xs" disabled={busy !== null} onClick={() => { if (window.confirm(`Remove ${u.name} from your Gym Bros?`)) void run(`rm-${u.id}`, () => friendAction('remove', { userId: u.id }), 'Gym Bro removed.'); }}>Remove</Btn>
                        <Btn variant="danger" className="px-3 py-1.5 text-xs" disabled={busy !== null} onClick={() => { if (window.confirm(`Block ${u.name}? You will not see each other.`)) void run(`blk-${u.id}`, () => friendAction('block', { userId: u.id }), 'User blocked.'); }}>Block</Btn>
                        <Btn variant="ghost" className="px-2 py-1.5 text-xs" disabled={busy !== null} onClick={() => { if (window.confirm(`Report ${u.name}? They will also be blocked.`)) void run(`rep-${u.id}`, () => friendAction('report', { userId: u.id, reason: 'Reported from profile' }), 'Report sent. User blocked.'); }}>Report</Btn>
                      </div>
                    </div>
                    {sm && (
                      <div className="mt-2">
                        {!sm.shareActivity || !sm.stats
                          ? <p className="text-[11px] text-steel">{u.name} turned off activity sharing. Their training stays private.</p>
                          : (
                            <>
                              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                                <Stat label="Workouts (28d)" value={`${sm.stats.workouts28d}`} />
                                <Stat label="Consistency" value={`${sm.stats.consistencyPct}%`} />
                                <Stat label="Improvement" value={`${sm.stats.improvementPct > 0 ? '+' : ''}${sm.stats.improvementPct}%`} />
                                <Stat label="Muscle coverage" value={`${sm.stats.coveragePct}%`} />
                                <Stat label="Records" value={`${sm.stats.prsCount}`} />
                              </div>
                              <p className="mt-1.5 text-[10px] text-steel">Shared summary only. Body weight, photos, nutrition, medical notes and individual session details are not shared.</p>
                            </>
                          )}
                      </div>
                    )}
                  </div>
                );
              })}</div>
            )}
          </Card>

          {s.blocked.length > 0 && (
            <Card>
              <SectionTitle>Blocked users</SectionTitle>
              <div className="space-y-1.5">{s.blocked.map((u) => (
                <div key={u.id} className="flex items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2 text-xs">
                  <div><p className="font-semibold">{u.name}</p><p className="text-[10px] text-steel">@{u.username}</p></div>
                  <Btn variant="outline" className="px-3 py-1.5 text-xs" disabled={busy !== null} onClick={() => void run(`unb-${u.id}`, () => friendAction('unblock', { userId: u.id }), 'User unblocked.')}>Unblock</Btn>
                </div>
              ))}</div>
            </Card>
          )}
        </div>
      )}

      {tab === 'leaderboard' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-steel">Only you and your Gym Bros who allow activity sharing are ranked.</p>
            <div className="flex gap-1">{[['week', 'This week'], ['month', 'This month']].map(([k, l]) => (
              <button key={k} onClick={() => setPeriod(k as 'week' | 'month')} className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${period === k ? 'bg-lime text-ink' : 'bg-carbon text-silver'}`}>{l}</button>
            ))}</div>
          </div>
          <Card>
            <SectionTitle>Leaderboard</SectionTitle>
            {!board ? <div className="skeleton h-24 w-full" /> : board.rows.length === 0 ? <p className="text-xs text-steel">No shared activity in this period yet.</p> : (
              <div className="space-y-1.5">{board.rows.map((r, i) => (
                <div key={r.id} className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${r.isMe ? 'bg-lime/10' : 'bg-carbon'}`}>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="tnum w-5 shrink-0 font-bold text-steel">{i + 1}</span>
                    <div className="min-w-0"><p className="truncate font-semibold">{r.name} {r.isMe && <span className="text-lime">(you)</span>}</p><p className="truncate text-[10px] text-steel">{r.workouts}/{r.expected || '—'} planned · consistency {r.consistencyPct}% · improvement {r.improvementPct}%</p></div>
                  </div>
                  <span className="tnum shrink-0 font-bold text-lime">{r.score}</span>
                </div>
              ))}</div>
            )}
            {board?.scoring && <p className="mt-2 text-[10px] leading-relaxed text-steel">{board.scoring}</p>}
          </Card>
        </div>
      )}

      {tab === 'challenges' && (
        <div className="space-y-4">
          <Card>
            <SectionTitle>Your challenges ({s.challenges.length})</SectionTitle>
            {s.challenges.length === 0 ? <Empty title="No challenges yet" text="Create a private consistency, workout or muscle coverage challenge and invite your Gym Bros." /> : (
              <div className="space-y-1.5">{s.challenges.map((c) => (
                <button key={c.id} onClick={() => go(`challenge/${c.id}`)} className="flex w-full items-center justify-between gap-2 rounded-lg bg-carbon px-3 py-2.5 text-left text-xs">
                  <div><p className="font-semibold">{c.name}</p><p className="text-[10px] text-steel">{TYPE_LABELS[c.type]} · {c.startDate} → {c.endDate} · {c.participants.length} member(s){c.endDate < dayKey(new Date()) ? ' · ended' : ''}</p></div>
                  <Icon name="right" size={15} className="text-steel" />
                </button>
              ))}</div>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <input className={inputCls + ' flex-1'} placeholder="Paste a challenge ID to join" value={joinId} onChange={(e) => setJoinId(e.target.value)} aria-label="Challenge ID" />
              <Btn variant="outline" disabled={!joinId.trim() || busy !== null} onClick={() => void run('join', async () => { await joinChallenge(joinId.trim()); setJoinId(''); }, 'Joined the challenge if you have an invite.')}>Join</Btn>
            </div>
          </Card>

          <Card>
            <SectionTitle action={!pro ? <Badge tone="pro">Customize with Pro</Badge> : undefined}>Create a challenge</SectionTitle>
            {!pro && <Notice tone="info">Free challenges use a 7-day consistency format with your Gym Bros. STRIVE Pro lets you pick the challenge type, dates, target and members.</Notice>}
            <div className="mt-2 grid gap-2.5 sm:grid-cols-2">
              <Field label="Name"><input className={inputCls} value={cName} maxLength={80} onChange={(e) => setCName(e.target.value)} placeholder="December consistency club" /></Field>
              <Field label="Type">
                <select className={inputCls} value={pro ? cType : 'consistency'} disabled={!pro} onChange={(e) => setCType(e.target.value as Challenge['type'])}>
                  {(Object.keys(TYPE_LABELS) as Challenge['type'][]).map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
                </select>
              </Field>
              <Field label="Start date"><input type="date" className={inputCls} value={pro ? cStart : dayKey(new Date())} disabled={!pro} onChange={(e) => setCStart(e.target.value)} /></Field>
              <Field label="End date"><input type="date" className={inputCls} value={pro ? cEnd : dayKey(addDays(new Date(), 7))} disabled={!pro} onChange={(e) => setCEnd(e.target.value)} /></Field>
              <Field label="Target workouts (workout count type)"><input type="number" min="1" max="60" className={inputCls} value={pro ? cTarget : '6'} disabled={!pro} onChange={(e) => setCTarget(e.target.value)} /></Field>
              <Field label="Description (optional)"><input className={inputCls} value={cDesc} maxLength={200} onChange={(e) => setCDesc(e.target.value)} /></Field>
            </div>
            <p className="mt-2 mb-1 text-[11px] font-semibold uppercase tracking-wider text-steel">Invite Gym Bros</p>
            {s.friends.length === 0 ? <p className="text-xs text-steel">Add Gym Bros in the Friends tab to invite them.</p> : (
              <div className="flex flex-wrap gap-1.5">{s.friends.map((f) => (
                <button key={f.id} type="button" disabled={!pro} onClick={() => setCPeople((cur) => (cur.includes(f.id) ? cur.filter((x) => x !== f.id) : [...cur, f.id]))}
                  className={`rounded-full border px-3 py-1.5 text-xs disabled:opacity-50 ${cPeople.includes(f.id) ? 'border-lime bg-lime/15 text-lime' : 'border-line bg-carbon text-silver'}`}>{f.name}</button>
              ))}</div>
            )}
            <p className="mt-2 text-[10px] text-steel">{TYPE_HINT[pro ? cType : 'consistency']}</p>
            <Btn className="mt-3 w-full" onClick={() => void submitChallenge()} disabled={creating}>{creating ? 'Creating…' : 'Create challenge'}</Btn>
          </Card>
        </div>
      )}
    </div>
  );
}

function InviteQr({ text }: { text: string }) {
  const matrix = useMemo(() => {
    try { return qrMatrix(text); } catch { return null; }
  }, [text]);
  if (!matrix) return <p className="text-xs text-steel">QR code is unavailable for this link.</p>;
  const n = matrix.length;
  const quiet = 4;
  const dim = n + quiet * 2;
  let path = '';
  for (let y = 0; y < n; y += 1) {
    for (let x = 0; x < n; x += 1) if (matrix[y][x]) path += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  }
  return (
    <svg viewBox={`0 0 ${dim} ${dim}`} className="h-48 w-48 rounded-lg bg-white" role="img" aria-label="Gym Bro invite QR code" shapeRendering="crispEdges">
      <rect width={dim} height={dim} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
