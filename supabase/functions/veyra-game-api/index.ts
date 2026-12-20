import { withSupabase } from "npm:@supabase/server";
import { createClient } from "npm:@supabase/supabase-js@2";
import { Chess } from "npm:chess.js@1.4.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

const projectUrl = Deno.env.get("SUPABASE_URL") ?? "";
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const serviceKey = secretKeys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

if (!projectUrl || !serviceKey) {
  throw new Error("Supabase server environment is missing URL or secret key.");
}

const admin = createClient(projectUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});


async function gameSocialAccess(gameId: string, userId: string) {
  const { data: game, error: gameError } = await admin.from("games")
    .select("id,white_player_id,black_player_id,status")
    .eq("id", gameId).maybeSingle();
  if (gameError || !game) return { game: null, isPlayer: false, allowed: false };
  const isPlayer = game.white_player_id === userId || game.black_player_id === userId;
  if (isPlayer) return { game, isPlayer: true, allowed: true };
  const { data: friendship, error: friendshipError } = await admin.from("friendships").select("id")
    .or("and(requester_id.eq." + userId + ",addressee_id.eq." + game.white_player_id + "),and(requester_id.eq." + game.white_player_id + ",addressee_id.eq." + userId + "),and(requester_id.eq." + userId + ",addressee_id.eq." + game.black_player_id + "),and(requester_id.eq." + game.black_player_id + ",addressee_id.eq." + userId + ")")
    .eq("status", "accepted").limit(1).maybeSingle();
  return { game, isPlayer: false, allowed: !friendshipError && !!friendship };
}

async function profileByUsername(username: string) {
  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) throw new Error("Kullanıcı adı 3–24 karakter olmalı.");
  const { data, error } = await admin.from("profiles").select("id,username,display_name").eq("username", username.toLowerCase()).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Bu Veyra oyuncusu bulunamadı.");
  return data;
}

const authenticatedHandler = withSupabase(
  { auth: "user" },
  async (req, ctx) => {
    try {
      if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

      const userId = ctx.userClaims?.sub;
      if (!userId) return json({ error: "Authentication required" }, 401);

      const body = await req.json();
      const action = body?.action;

      const tacticsPuzzles = {
        "rook-mate": {
          title: "Vezir ve kale koordinasyonu",
          fen: "7k/6pp/5Q2/8/8/8/8/6RK w - - 0 1",
          solution: "f6g7",
          goal: "Tek hamlede mat"
        },
        "queen-support-mate": {
          title: "Şah desteğiyle mat",
          fen: "k7/8/1QK5/8/8/8/8/8 w - - 0 1",
          solution: "b6b7",
          goal: "Tek hamlede mat"
        }
      } as const;

      if (action === "tactics_duel_snapshot") {
        const now = new Date().toISOString();
        await admin.from("tactics_duels").update({ status: "expired" })
          .in("status", ["pending", "active"]).lt("expires_at", now);
        const { data: relations, error: relationError } = await admin.from("friendships")
          .select("requester_id,addressee_id").or("requester_id.eq." + userId + ",addressee_id.eq." + userId)
          .eq("status", "accepted").limit(100);
        if (relationError) return json({ error: "Could not load friends for tactical duels." }, 400);
        const friendIds = [...new Set((relations ?? []).map((r: {requester_id:string;addressee_id:string}) => r.requester_id === userId ? r.addressee_id : r.requester_id))];
        const { data: friends, error: friendsError } = friendIds.length
          ? await admin.from("profiles").select("id,username,display_name").in("id", friendIds)
          : { data: [], error: null };
        if (friendsError) return json({ error: "Could not load friend profiles." }, 400);
        const { data: duels, error: duelsError } = await admin.from("tactics_duels")
          .select("id,challenger_id,opponent_id,puzzle_id,status,winner_id,created_at,expires_at")
          .or("challenger_id.eq." + userId + ",opponent_id.eq." + userId)
          .order("created_at", { ascending: false }).limit(30);
        if (duelsError) return json({ error: "Could not load tactical duels." }, 400);
        const visibleDuels = (duels ?? []).map((duel: {puzzle_id:string;status:string}) => ({
          ...duel,
          puzzle: duel.status === "active" ? {
            title: tacticsPuzzles[duel.puzzle_id as keyof typeof tacticsPuzzles]?.title ?? "Taktik sorusu",
            fen: tacticsPuzzles[duel.puzzle_id as keyof typeof tacticsPuzzles]?.fen ?? "",
            goal: tacticsPuzzles[duel.puzzle_id as keyof typeof tacticsPuzzles]?.goal ?? "Matı bul"
          } : undefined
        }));
        const utcNow = new Date();
        const weekStartDate = new Date(Date.UTC(utcNow.getUTCFullYear(), utcNow.getUTCMonth(), utcNow.getUTCDate()));
        weekStartDate.setUTCDate(weekStartDate.getUTCDate() - ((weekStartDate.getUTCDay() + 6) % 7));
        const weekStart = weekStartDate.toISOString().slice(0, 10);
        const [weeklyResult, myWeeklyResult, myStatsResult, awardsResult] = await Promise.all([
          admin.from("tactics_duel_weekly_scores").select("user_id,points,wins,current_streak,best_streak")
            .eq("week_start", weekStart).order("points", { ascending: false }).order("wins", { ascending: false }).limit(10),
          admin.from("tactics_duel_weekly_scores").select("points,wins,current_streak,best_streak")
            .eq("user_id", userId).eq("week_start", weekStart).maybeSingle(),
          admin.from("tactics_duel_stats").select("total_wins,current_streak,best_streak,total_points")
            .eq("user_id", userId).maybeSingle(),
          admin.from("tactics_duel_awards").select("award_key,period_key,earned_at,metadata")
            .eq("user_id", userId).order("earned_at", { ascending: false }).limit(100)
        ]);
        if (weeklyResult.error || myWeeklyResult.error || myStatsResult.error || awardsResult.error) {
          return json({ error: "Düello puanları yüklenemedi." }, 400);
        }
        const rankedIds = (weeklyResult.data ?? []).map((row: {user_id:string}) => row.user_id);
        const { data: rankedProfiles, error: rankedProfilesError } = rankedIds.length
          ? await admin.from("profiles").select("id,username,display_name").in("id", rankedIds)
          : { data: [], error: null };
        if (rankedProfilesError) return json({ error: "Haftalık sıralama profilleri yüklenemedi." }, 400);
        const rankedProfileMap = new Map<string, {id:string;username:string;display_name:string}>((rankedProfiles ?? []).map((profile: {id:string;username:string;display_name:string}) => [profile.id, profile] as const));
        const leaderboard = (weeklyResult.data ?? []).map((row: {user_id:string;points:number;wins:number;current_streak:number;best_streak:number}, index:number) => ({
          rank: index + 1,
          user_id: row.user_id,
          username: rankedProfileMap.get(row.user_id)?.username ?? "Veyra oyuncusu",
          display_name: rankedProfileMap.get(row.user_id)?.display_name ?? "Veyra oyuncusu",
          points: row.points,
          wins: row.wins,
          current_streak: row.current_streak,
          best_streak: row.best_streak
        }));
        return json({
          friends: friends ?? [],
          duels: visibleDuels,
          weekly: {
            weekStart,
            leaderboard,
            me: {
              weekly: myWeeklyResult.data ?? { points: 0, wins: 0, current_streak: 0, best_streak: 0 },
              allTime: myStatsResult.data ?? { total_wins: 0, current_streak: 0, best_streak: 0, total_points: 0 },
              awards: awardsResult.data ?? []
            }
          }
        });
      }

      if (action === "create_tactics_duel") {
        let target: {id:string;username:string};
        let puzzleId: keyof typeof tacticsPuzzles;
        const sourceDuelId = String(body.source_duel_id ?? "");
        if (sourceDuelId) {
          if (!/^[0-9a-f-]{36}$/i.test(sourceDuelId)) return json({ error: "Geçersiz rövanş referansı." }, 400);
          const { data: previous, error: previousError } = await admin.from("tactics_duels")
            .select("challenger_id,opponent_id,puzzle_id,status").eq("id", sourceDuelId).maybeSingle();
          if (previousError || !previous || previous.status !== "completed" || ![previous.challenger_id,previous.opponent_id].includes(userId)) {
            return json({ error: "Yalnızca tamamlanmış kendi düellolarına rövanş gönderebilirsin." }, 403);
          }
          const targetId = previous.challenger_id === userId ? previous.opponent_id : previous.challenger_id;
          const { data: targetProfile, error: targetError } = await admin.from("profiles").select("id,username").eq("id", targetId).maybeSingle();
          if (targetError || !targetProfile) return json({ error: "Rövanş oyuncusu bulunamadı." }, 404);
          target = targetProfile;
          puzzleId = previous.puzzle_id as keyof typeof tacticsPuzzles;
        } else {
          target = await profileByUsername(String(body.username ?? "").trim());
          const puzzleIds = Object.keys(tacticsPuzzles) as Array<keyof typeof tacticsPuzzles>;
          puzzleId = puzzleIds[Math.floor(Math.random() * puzzleIds.length)];
        }
        if (target.id === userId) return json({ error: "Kendine düello gönderemezsin." }, 400);
        const { data: friendship, error: friendshipError } = await admin.from("friendships")
          .select("id").or("and(requester_id.eq." + userId + ",addressee_id.eq." + target.id + "),and(requester_id.eq." + target.id + ",addressee_id.eq." + userId + ")")
          .eq("status", "accepted").maybeSingle();
        if (friendshipError || !friendship) return json({ error: "Düello göndermek için önce Veyra'da arkadaş olmalısınız." }, 403);
        const { data, error } = await admin.from("tactics_duels").insert({
          challenger_id: userId, opponent_id: target.id, puzzle_id: puzzleId
        }).select("id").single();
        if (error) return json({ error: "Taktik düellosu oluşturulamadı.", detail: error.message }, 400);
        return json({ sent: true, duel_id: data.id, username: target.username, rematch: Boolean(sourceDuelId) });
      }

      if (action === "respond_tactics_duel") {
        const duelId = String(body.duel_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(duelId) || typeof body.accept !== "boolean") return json({ error: "Geçersiz düello yanıtı." }, 400);
        const status = body.accept ? "active" : "declined";
        const { data, error } = await admin.from("tactics_duels").update({
          status, accepted_at: body.accept ? new Date().toISOString() : null,
          finished_at: body.accept ? null : new Date().toISOString()
        }).eq("id", duelId).eq("opponent_id", userId).eq("status", "pending")
          .gt("expires_at", new Date().toISOString()).select("id,status").maybeSingle();
        if (error) return json({ error: "Düello yanıtı kaydedilemedi.", detail: error.message }, 400);
        if (!data) return json({ error: "Düello bulunamadı, süresi dolmuş veya zaten yanıtlanmış." }, 404);
        return json({ updated: true, status: data.status });
      }

      if (action === "solve_tactics_duel") {
        const duelId = String(body.duel_id ?? "");
        const uci = String(body.uci ?? "").toLowerCase();
        if (!/^[0-9a-f-]{36}$/i.test(duelId) || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return json({ error: "Geçersiz düello hamlesi." }, 400);
        const { data: duel, error: duelError } = await admin.from("tactics_duels")
          .select("id,challenger_id,opponent_id,puzzle_id,status,winner_id,expires_at")
          .eq("id", duelId).maybeSingle();
        if (duelError || !duel) return json({ error: "Düello bulunamadı." }, 404);
        if (![duel.challenger_id, duel.opponent_id].includes(userId)) return json({ error: "Bu düellonun katılımcısı değilsin." }, 403);
        if (duel.status !== "active" || new Date(duel.expires_at).getTime() <= Date.now()) return json({ error: "Düello artık aktif değil." }, 409);
        if (duel.winner_id) return json({ correct: false, won: false, winner_id: duel.winner_id });
        const puzzle = tacticsPuzzles[duel.puzzle_id as keyof typeof tacticsPuzzles];
        if (!puzzle) return json({ error: "Taktik sorusu bulunamadı." }, 400);
        const chess = new Chess(puzzle.fen);
        let move;
        try { move = chess.move({ from: uci.slice(0,2), to: uci.slice(2,4), ...(uci[4] ? { promotion: uci[4] } : {}) }); }
        catch { return json({ error: "Bu hamle yasal değil." }, 400); }
        if (!move) return json({ error: "Bu hamle yasal değil." }, 400);
        const submitted = move.from + move.to + (move.promotion ?? "");
        if (submitted !== puzzle.solution || !chess.isCheckmate()) return json({ correct: false, won: false });
        const utcNow = new Date();
        const weekStartDate = new Date(Date.UTC(utcNow.getUTCFullYear(), utcNow.getUTCMonth(), utcNow.getUTCDate()));
        weekStartDate.setUTCDate(weekStartDate.getUTCDate() - ((weekStartDate.getUTCDay() + 6) % 7));
        const weekStart = weekStartDate.toISOString().slice(0, 10);
        const { data: claim, error: claimError } = await admin.rpc("claim_tactics_duel_win", {
          p_duel_id: duelId,
          p_user_id: userId,
          p_week_start: weekStart
        });
        if (claimError) return json({ error: "Düello sonucu ve puanlar kaydedilemedi.", detail: claimError.message }, 409);
        if (claim?.claimed) return json({ correct: true, won: true, winner_id: userId, points_awarded: 3, stats: claim });
        if (claim?.reason === "already_claimed") return json({ correct: true, won: false, winner_id: claim.winner_id });
        return json({ error: "Düello artık sonuçlandırılamıyor.", detail: claim?.reason ?? "unknown" }, 409);
      }



      if (action === "verify_platform") {
        const provider = String(body.provider ?? "");
        let username = "";
        if (provider === "lichess") {
          const accessToken = String(body.access_token ?? "");
          if (accessToken.length < 20 || accessToken.length > 4096) return json({ error: "Invalid Lichess token." }, 400);
          const response = await fetch("https://lichess.org/api/account", { headers: { Authorization: "Bearer " + accessToken, Accept: "application/json" } });
          if (!response.ok) return json({ error: "Lichess OAuth token could not be verified." }, 401);
          const account = await response.json();
          username = String(account.username ?? "");
        } else if (provider === "chesscom") {
          username = String(body.username ?? "").trim();
          const challenge = String(body.challenge ?? "").trim();
          if (!/^[a-zA-Z0-9_-]{1,25}$/.test(username) || !/^CA-[A-Z0-9]{8}$/.test(challenge)) return json({ error: "Invalid Chess.com verification details." }, 400);
          const response = await fetch("https://api.chess.com/pub/player/" + encodeURIComponent(username.toLowerCase()), { headers: { Accept: "application/json" } });
          if (!response.ok) return json({ error: "Chess.com public profile could not be loaded." }, 404);
          const profile = await response.json();
          if (String(profile.name ?? "").trim() !== challenge) return json({ error: "The verification code is not visible in the Chess.com public Name field yet." }, 403);
          username = String(profile.username ?? username);
        } else return json({ error: "Unsupported platform." }, 400);
        if (!username) return json({ error: "Platform did not return a username." }, 400);
        const { error } = await admin.from("linked_platform_accounts").upsert({ user_id: userId, provider, username, verified_at: new Date().toISOString() }, { onConflict: "user_id,provider" });
        if (error) return json({ error: "Could not save verified platform account.", detail: error.message }, 400);
        return json({ verified: true, provider, username });
      }
      if (action === "unlink_platform") {
        const provider = String(body.provider ?? "");
        if (!["lichess","chesscom"].includes(provider)) return json({ error: "Unsupported platform." }, 400);
        const { error } = await admin.from("linked_platform_accounts").delete().eq("user_id", userId).eq("provider", provider);
        if (error) return json({ error: "Could not unlink platform account." }, 400);
        return json({ unlinked: true, provider });
      }
      if (action === "get_linked_status") {
        const { data, error } = await admin.from("linked_platform_accounts").select("provider,username,verified_at").eq("user_id", userId);
        if (error) return json({ error: "Could not load linked account status." }, 400);
        return json({ verified: (data ?? []).length > 0, accounts: data ?? [] });
      }
      if (action === "presence_ping") {
        const { error } = await admin.from("profiles").update({ last_seen_at: new Date().toISOString() }).eq("id", userId);
        if (error) return json({ error: "Could not update online status." }, 400);
        return json({ online: true, last_seen_at: new Date().toISOString() });
      }
      if (action === "social_snapshot") {
        const { data: relations, error: relationError } = await admin.from("friendships").select("id,requester_id,addressee_id,status,created_at").or("requester_id.eq." + userId + ",addressee_id.eq." + userId).order("created_at", { ascending: false }).limit(100);
        if (relationError) return json({ error: "Could not load friend list." }, 400);
        const { data: challenges, error: challengeError } = await admin.from("game_challenges").select("id,challenger_id,opponent_id,status,time_control_seconds,increment_seconds,rated,created_at").or("challenger_id.eq." + userId + ",opponent_id.eq." + userId).eq("status", "pending").order("created_at", { ascending: false }).limit(50);
        if (challengeError) return json({ error: "Could not load challenges." }, 400);
        const friendIds = [...new Set((relations ?? []).filter((item: {status:string;requester_id:string;addressee_id:string}) => item.status === "accepted").map((item: {requester_id:string;addressee_id:string}) => item.requester_id === userId ? item.addressee_id : item.requester_id))];
        const { data: liveGames, error: liveGamesError } = friendIds.length
          ? await admin.from("games").select("id,white_player_id,black_player_id,status,current_fen,time_control_seconds,increment_seconds,white_clock_ms,black_clock_ms,started_at,last_move_at,rated").eq("status", "in_progress").or("white_player_id.in.(" + friendIds.join(",") + "),black_player_id.in.(" + friendIds.join(",") + ")").order("started_at", { ascending: false }).limit(30)
          : { data: [], error: null };
        if (liveGamesError) return json({ error: "Could not load friends' live games." }, 400);
        const spectatableGames = (liveGames ?? []).filter((game: {white_player_id:string;black_player_id:string}) => game.white_player_id !== userId && game.black_player_id !== userId);
        const ids = new Set<string>();
        for (const item of relations ?? []) { ids.add(item.requester_id); ids.add(item.addressee_id); }
        for (const item of challenges ?? []) { ids.add(item.challenger_id); ids.add(item.opponent_id); }
        for (const game of spectatableGames) { ids.add(game.white_player_id); ids.add(game.black_player_id); }
        ids.delete(userId);
        const { data: profiles, error: profilesError } = ids.size ? await admin.from("profiles").select("id,username,display_name,rating_bullet,rating_blitz,rating_rapid,rating_classical,last_seen_at").in("id", [...ids]) : { data: [], error: null };
        if (profilesError) return json({ error: "Could not load player profiles." }, 400);
        return json({ relations: relations ?? [], challenges: challenges ?? [], profiles: profiles ?? [], liveGames: spectatableGames });
      }
      if (["game_social_snapshot", "send_game_chat", "send_game_reaction", "spectator_ping", "spectator_leave"].includes(action)) {
        const gameId = String(body.game_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(gameId)) return json({ error: "Geçersiz maç kimliği." }, 400);
        const access = await gameSocialAccess(gameId, userId);
        if (!access.game) return json({ error: "Maç bulunamadı." }, 404);
        if (!access.allowed) return json({ error: "Bu maçın sohbeti ve canlı alanı yalnızca oyunculara ve kabul edilmiş arkadaşlarına açıktır." }, 403);

        if (action === "spectator_leave") {
          const { error } = await admin.from("game_spectator_presence").delete().eq("game_id", gameId).eq("user_id", userId);
          if (error) return json({ error: "İzleyici oturumu kapatılamadı." }, 400);
          return json({ left: true });
        }

        if (action === "spectator_ping") {
          if (access.isPlayer) return json({ error: "Oyuncular izleyici sayısına dahil edilmez." }, 409);
          if (access.game.status !== "in_progress") return json({ spectator_count: 0, active: false });
          const seenAt = new Date().toISOString();
          const { error: upsertError } = await admin.from("game_spectator_presence")
            .upsert({ game_id: gameId, user_id: userId, last_seen_at: seenAt }, { onConflict: "game_id,user_id" });
          if (upsertError) return json({ error: "İzleyici durumu güncellenemedi." }, 400);
          await admin.from("game_spectator_presence").delete().eq("game_id", gameId).lt("last_seen_at", new Date(Date.now() - 45000).toISOString());
          const { count, error: countError } = await admin.from("game_spectator_presence").select("user_id", { count: "exact", head: true })
            .eq("game_id", gameId).gte("last_seen_at", new Date(Date.now() - 45000).toISOString());
          if (countError) return json({ error: "İzleyici sayısı alınamadı." }, 400);
          return json({ spectator_count: count ?? 0, active: true });
        }

        if (action === "send_game_chat") {
          if (access.game.status !== "in_progress") return json({ error: "Maç sohbeti yalnızca canlı maç sırasında açık." }, 409);
          const message = String(body.body ?? "").trim();
          if (!message || message.length > 280) return json({ error: "Mesaj 1–280 karakter arasında olmalı." }, 400);
          const since = new Date(Date.now() - 1100).toISOString();
          const { count: recentCount, error: rateError } = await admin.from("game_chat_messages").select("id", { count: "exact", head: true })
            .eq("game_id", gameId).eq("sender_id", userId).gte("created_at", since);
          if (rateError) return json({ error: "Mesaj sınırı kontrol edilemedi." }, 400);
          if ((recentCount ?? 0) > 0) return json({ error: "Çok hızlı mesaj gönderiyorsun. Biraz bekle." }, 429);
          const { data: saved, error: insertError } = await admin.from("game_chat_messages")
            .insert({ game_id: gameId, sender_id: userId, body: message })
            .select("id,game_id,sender_id,body,created_at").single();
          if (insertError) return json({ error: "Mesaj gönderilemedi." }, 400);
          return json({ message: saved });
        }

        if (action === "send_game_reaction") {
          if (access.game.status !== "in_progress") return json({ error: "Tepkiler yalnızca canlı maç sırasında gönderilebilir." }, 409);
          const reaction = String(body.reaction ?? "");
          if (!["👏", "🔥", "✨", "💚", "♟️"].includes(reaction)) return json({ error: "Desteklenmeyen tepki." }, 400);
          const since = new Date(Date.now() - 1400).toISOString();
          const { count: recentCount, error: rateError } = await admin.from("game_live_reactions").select("id", { count: "exact", head: true })
            .eq("game_id", gameId).eq("sender_id", userId).gte("created_at", since);
          if (rateError) return json({ error: "Tepki sınırı kontrol edilemedi." }, 400);
          if ((recentCount ?? 0) > 0) return json({ error: "Yeni tepki göndermeden önce biraz bekle." }, 429);
          const { data: saved, error: insertError } = await admin.from("game_live_reactions")
            .insert({ game_id: gameId, sender_id: userId, reaction })
            .select("id,game_id,sender_id,reaction,created_at").single();
          if (insertError) return json({ error: "Tepki gönderilemedi." }, 400);
          return json({ reaction: saved });
        }

        await admin.from("game_spectator_presence").delete().eq("game_id", gameId).lt("last_seen_at", new Date(Date.now() - 45000).toISOString());
        const [messagesResult, reactionsResult, presenceResult] = await Promise.all([
          admin.from("game_chat_messages").select("id,game_id,sender_id,body,created_at").eq("game_id", gameId).order("created_at", { ascending: false }).limit(60),
          admin.from("game_live_reactions").select("id,game_id,sender_id,reaction,created_at").eq("game_id", gameId).order("created_at", { ascending: false }).limit(10),
          admin.from("game_spectator_presence").select("user_id", { count: "exact", head: true }).eq("game_id", gameId).gte("last_seen_at", new Date(Date.now() - 45000).toISOString())
        ]);
        if (messagesResult.error || reactionsResult.error || presenceResult.error) return json({ error: "Canlı maç alanı yüklenemedi." }, 400);
        const rows = [...(messagesResult.data ?? []), ...(reactionsResult.data ?? [])];
        const senderIds = [...new Set(rows.map((row: { sender_id: string }) => row.sender_id))];
        const { data: senderProfiles, error: senderError } = senderIds.length
          ? await admin.from("profiles").select("id,username,display_name").in("id", senderIds)
          : { data: [], error: null };
        if (senderError) return json({ error: "Mesaj gönderenler yüklenemedi." }, 400);
        const profileMap = new Map((senderProfiles ?? []).map((profile: {id:string;username:string;display_name:string}) => [profile.id, profile]));
        const attachSender = (row: Record<string, unknown>) => ({ ...row, sender: profileMap.get(String(row.sender_id)) ?? { username: "oyuncu", display_name: "Veyra oyuncusu" } });
        return json({
          messages: (messagesResult.data ?? []).reverse().map(attachSender),
          reactions: (reactionsResult.data ?? []).reverse().map(attachSender),
          spectator_count: presenceResult.count ?? 0,
          is_player: access.isPlayer,
          game_status: access.game.status
        });
      }

      if (action === "spectator_snapshot") {
        const gameId = String(body.game_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(gameId)) return json({ error: "Invalid game id." }, 400);
        const { data: game, error: gameError } = await admin.from("games")
          .select("id,white_player_id,black_player_id,status,current_fen,time_control_seconds,increment_seconds,white_clock_ms,black_clock_ms,started_at,last_move_at,rated,result,termination,finished_at")
          .eq("id", gameId).maybeSingle();
        if (gameError || !game) return json({ error: "Game not found." }, 404);
        if (game.white_player_id === userId || game.black_player_id === userId) return json({ error: "Your own game is available in the online game screen." }, 403);
        if (!["in_progress", "completed"].includes(game.status)) return json({ error: "This game is not available to spectate." }, 409);
        const { data: friendship, error: friendshipError } = await admin.from("friendships").select("id")
          .or("and(requester_id.eq." + userId + ",addressee_id.eq." + game.white_player_id + "),and(requester_id.eq." + game.white_player_id + ",addressee_id.eq." + userId + "),and(requester_id.eq." + userId + ",addressee_id.eq." + game.black_player_id + "),and(requester_id.eq." + game.black_player_id + ",addressee_id.eq." + userId + ")")
          .eq("status", "accepted").limit(1).maybeSingle();
        if (friendshipError || !friendship) return json({ error: "Only accepted friends' games can be spectated." }, 403);
        const { data: playerProfiles, error: playerProfilesError } = await admin.from("profiles").select("id,username,display_name,rating_blitz")
          .in("id", [game.white_player_id, game.black_player_id]);
        if (playerProfilesError) return json({ error: "Could not load game players." }, 400);
        return json({ game, players: playerProfiles ?? [] });
      }
      if (action === "social_profile_snapshot") {
        const targetId = String(body.user_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(targetId)) return json({ error: "Geçersiz oyuncu profili." }, 400);
        if (targetId !== userId) {
          const { data: friendship, error: friendshipError } = await admin.from("friendships").select("id")
            .or("and(requester_id.eq." + userId + ",addressee_id.eq." + targetId + "),and(requester_id.eq." + targetId + ",addressee_id.eq." + userId + ")")
            .eq("status", "accepted").maybeSingle();
          if (friendshipError || !friendship) return json({ error: "Bu oyuncunun ayrıntılı profili yalnızca arkadaşlarına açıktır." }, 403);
        }
        const { data: profile, error: profileError } = await admin.from("profiles")
          .select("id,username,display_name,avatar_url,bio,rating_bullet,rating_blitz,rating_rapid,rating_classical,games_played,wins,draws,losses,created_at")
          .eq("id", targetId).maybeSingle();
        if (profileError || !profile) return json({ error: "Oyuncu profili bulunamadı." }, 404);
        const gameFilter = "and(white_player_id.eq." + userId + ",black_player_id.eq." + targetId + "),and(white_player_id.eq." + targetId + ",black_player_id.eq." + userId + ")";
        const [gamesResult, duelsResult] = await Promise.all([
          admin.from("games").select("id,white_player_id,black_player_id,result,termination,time_control_seconds,increment_seconds,rated,finished_at")
            .eq("status", "completed").or(gameFilter).order("finished_at", { ascending: false }).limit(20),
          admin.from("tactics_duels").select("id,challenger_id,opponent_id,puzzle_id,status,winner_id,created_at,finished_at")
            .or("and(challenger_id.eq." + userId + ",opponent_id.eq." + targetId + "),and(challenger_id.eq." + targetId + ",opponent_id.eq." + userId + ")")
            .order("created_at", { ascending: false }).limit(20)
        ]);
        if (gamesResult.error || duelsResult.error) return json({ error: "Arkadaş geçmişi yüklenemedi." }, 400);
        const games = (gamesResult.data ?? []).map((game: {id:string;white_player_id:string;black_player_id:string;result:string|null;termination:string|null;time_control_seconds:number;increment_seconds:number;rated:boolean;finished_at:string|null}) => ({
          ...game,
          my_color: game.white_player_id === userId ? "white" : "black",
          my_result: game.result === "1/2-1/2" ? "draw" : (game.result === "1-0" && game.white_player_id === userId) || (game.result === "0-1" && game.black_player_id === userId) ? "win" : "loss"
        }));
        const tacticalHistory = (duelsResult.data ?? []).map((duel: {id:string;challenger_id:string;opponent_id:string;puzzle_id:string;status:string;winner_id:string|null;created_at:string;finished_at:string|null}) => ({
          id: duel.id,
          puzzle_id: duel.puzzle_id,
          status: duel.status,
          winner_id: duel.winner_id,
          created_at: duel.created_at,
          finished_at: duel.finished_at,
          my_result: duel.status === "completed" ? (duel.winner_id === userId ? "win" : "loss") : duel.status
        }));
        return json({ profile, games, tacticalHistory });
      }
      if (action === "weekly_league_snapshot") {
        const start = new Date(String(body.week_start ?? ""));
        const end = new Date(String(body.week_end ?? ""));
        const span = end.getTime() - start.getTime();
        if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || span < 6 * 86400000 || span > 8 * 86400000) {
          return json({ error: "Invalid weekly league date range." }, 400);
        }
        const { data: games, error: gamesError } = await admin
          .from("games")
          .select("id,white_player_id,black_player_id,result,finished_at")
          .eq("status", "completed")
          .eq("rated", true)
          .gte("finished_at", start.toISOString())
          .lt("finished_at", end.toISOString())
          .not("result", "is", null)
          .order("finished_at", { ascending: false })
          .limit(5000);
        if (gamesError) return json({ error: "Could not load weekly league games." }, 400);
        const totals = new Map<string, { games: number; wins: number; draws: number; losses: number; points: number }>();
        const addResult = (id: string, outcome: "win" | "draw" | "loss") => {
          const row = totals.get(id) ?? { games: 0, wins: 0, draws: 0, losses: 0, points: 0 };
          row.games++;
          if (outcome === "win") { row.wins++; row.points += 3; }
          else if (outcome === "draw") { row.draws++; row.points += 1; }
          else row.losses++;
          totals.set(id, row);
        };
        for (const game of games ?? []) {
          if (game.result === "1-0") { addResult(game.white_player_id, "win"); addResult(game.black_player_id, "loss"); }
          else if (game.result === "0-1") { addResult(game.white_player_id, "loss"); addResult(game.black_player_id, "win"); }
          else if (game.result === "1/2-1/2") { addResult(game.white_player_id, "draw"); addResult(game.black_player_id, "draw"); }
        }
        const ids = [...totals.keys()];
        const { data: profiles, error: profilesError } = ids.length
          ? await admin.from("profiles").select("id,username,display_name").in("id", ids)
          : { data: [], error: null };
        if (profilesError) return json({ error: "Could not load weekly league players." }, 400);
        const names = new Map((profiles ?? []).map((profile: { id: string; username: string; display_name: string }) => [profile.id, profile]));
        const standings = ids.map(id => ({
          user_id: id,
          username: names.get(id)?.username ?? "player",
          display_name: names.get(id)?.display_name ?? "Veyra Player",
          ...totals.get(id)!,
        })).sort((a, b) => b.points - a.points || b.wins - a.wins || b.draws - a.draws || a.username.localeCompare(b.username));
        const ranked = standings.map((row, index) => ({ ...row, rank: index + 1 }));
        return json({ standings: ranked.slice(0, 25), my_standing: ranked.find(row => row.user_id === userId) ?? null, total_players: ranked.length, games_counted: (games ?? []).length });
      }
      if (action === "send_friend_request") {
        const target = await profileByUsername(String(body.username ?? "").trim());
        if (target.id === userId) return json({ error: "You cannot add yourself." }, 400);
        const { data: existing, error: lookupError } = await admin.from("friendships").select("*").or("and(requester_id.eq." + userId + ",addressee_id.eq." + target.id + "),and(requester_id.eq." + target.id + ",addressee_id.eq." + userId + ")").maybeSingle();
        if (lookupError) return json({ error: "Could not check existing friendship." }, 400);
        if (existing?.status === "accepted") return json({ error: "You are already friends." }, 409);
        if (existing?.status === "pending") return json({ error: "A friend request is already pending." }, 409);
        const write = existing
          ? await admin.from("friendships").update({ requester_id: userId, addressee_id: target.id, status: "pending", created_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", existing.id)
          : await admin.from("friendships").insert({ requester_id: userId, addressee_id: target.id, status: "pending" });
        if (write.error) return json({ error: "Could not send friend request.", detail: write.error.message }, 400);
        return json({ sent: true, username: target.username });
      }
      if (action === "respond_friend_request") {
        const { data, error } = await admin.from("friendships").update({ status: body.accept === true ? "accepted" : "declined", updated_at: new Date().toISOString() })
          .eq("id", String(body.request_id ?? "")).eq("addressee_id", userId).eq("status", "pending").select("id,status").maybeSingle();
        if (error) return json({ error: "Could not respond to friend request." }, 400);
        if (!data) return json({ error: "Friend request not found or already handled." }, 404);
        return json({ updated: true, status: data.status });
      }
      if (action === "send_challenge") {
        const target = await profileByUsername(String(body.username ?? "").trim());
        if (target.id === userId) return json({ error: "You cannot challenge yourself." }, 400);
        const { data: friendship, error: friendshipError } = await admin.from("friendships").select("id").or("and(requester_id.eq." + userId + ",addressee_id.eq." + target.id + "),and(requester_id.eq." + target.id + ",addressee_id.eq." + userId + ")").eq("status", "accepted").maybeSingle();
        if (friendshipError || !friendship) return json({ error: "Özel maç için önce arkadaş olmalısınız." }, 403);
        const seconds = Number(body.time_control_seconds), increment = Number(body.increment_seconds ?? 0);
        if (!Number.isInteger(seconds) || seconds < 10 || seconds > 86400 || !Number.isInteger(increment) || increment < 0 || increment > 120) return json({ error: "Invalid custom time control." }, 400);
        const { data, error } = await admin.from("game_challenges").insert({ challenger_id: userId, opponent_id: target.id, time_control_seconds: seconds, increment_seconds: increment, rated: true }).select("id").single();
        if (error) return json({ error: "Could not send challenge.", detail: error.message }, 400);
        return json({ sent: true, challenge_id: data.id });
      }
      if (action === "respond_challenge") {
        const challengeId = String(body.challenge_id ?? "");
        if (body.accept === true) {
          const { data: challenge, error: challengeError } = await admin.from("game_challenges").select("challenger_id").eq("id", challengeId).eq("opponent_id", userId).eq("status", "pending").maybeSingle();
          if (challengeError || !challenge) return json({ error: "Challenge not found or no longer pending." }, 404);
          const { data, error } = await admin.rpc("veyra_accept_challenge", { p_challenge_id: challengeId, p_user_id: userId });
          if (error) return json({ error: "Could not accept challenge.", detail: error.message }, 409);
          return json(data);
        }
        const { data, error } = await admin.from("game_challenges").update({ status: "declined", responded_at: new Date().toISOString() })
          .eq("id", challengeId).eq("opponent_id", userId).eq("status", "pending").select("id").maybeSingle();
        if (error) return json({ error: "Could not decline challenge." }, 400);
        if (!data) return json({ error: "Challenge not found or no longer pending." }, 404);
        return json({ declined: true });
      }


      if (action === "create_private_room") {
        const seconds = Number(body.time_control_seconds ?? 180);
        const increment = Number(body.increment_seconds ?? 2);
        if (!Number.isInteger(seconds) || seconds < 10 || seconds > 86400 ||
            !Number.isInteger(increment) || increment < 0 || increment > 120) {
          return json({ error: "Geçersiz özel maç süresi." }, 400);
        }
        const { data: activeGame, error: activeError } = await admin.from("games").select("id")
          .eq("status", "in_progress").or("white_player_id.eq." + userId + ",black_player_id.eq." + userId).limit(1).maybeSingle();
        if (activeError) return json({ error: "Aktif maç kontrol edilemedi." }, 400);
        if (activeGame) return json({ error: "Önce devam eden maçını tamamlamalısın." }, 409);
        const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const random = new Uint8Array(10);
        crypto.getRandomValues(random);
        const inviteCode = Array.from(random, byte => alphabet[byte % alphabet.length]).join("");
        const tokenBytes = new Uint8Array(32);
        crypto.getRandomValues(tokenBytes);
        const inviteToken = Array.from(tokenBytes, byte => byte.toString(16).padStart(2, "0")).join("");
        const digest = async (value: string) => {
          const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
          return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
        };
        const [codeHash, tokenHash] = await Promise.all([digest(inviteCode), digest(inviteToken)]);
        const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
        const { data: room, error: insertError } = await admin.from("private_game_rooms").insert({
          host_id: userId, invite_code_hash: codeHash, invite_token_hash: tokenHash,
          time_control_seconds: seconds, increment_seconds: increment, rated: false, expires_at: expiresAt
        }).select("id,host_id,status,expires_at,time_control_seconds,increment_seconds").single();
        if (insertError) return json({ error: "Özel oda oluşturulamadı.", detail: insertError.message }, 400);
        return json({ created: true, room: { ...room, invite_code: inviteCode, invite_token: inviteToken } });
      }

      if (action === "join_private_room") {
        const token = String(body.invite_token ?? "").trim().toLowerCase();
        const code = String(body.invite_code ?? "").trim().toUpperCase();
        if (!token && !/^[A-HJ-NP-Z2-9]{10}$/.test(code)) return json({ error: "10 karakterli geçerli oda kodunu veya davet bağlantısını gir." }, 400);
        if (token && !/^[a-f0-9]{64}$/.test(token)) return json({ error: "Davet bağlantısı geçersiz." }, 400);
        const raw = token || code;
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
        const hash = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
        const column = token ? "invite_token_hash" : "invite_code_hash";
        const { data: room, error: roomError } = await admin.from("private_game_rooms")
          .select("id,host_id,guest_id,status,expires_at").eq(column, hash).maybeSingle();
        if (roomError || !room) return json({ error: "Oda bulunamadı. Kod yanlış olabilir." }, 404);
        if (room.host_id === userId) return json({ error: "Kendi odana katılamazsın. Rakibinin katılmasını bekle." }, 409);
        if (room.status !== "waiting" || room.guest_id) return json({ error: "Bu oda artık katılıma açık değil." }, 409);
        if (new Date(room.expires_at).getTime() <= Date.now()) {
          await admin.from("private_game_rooms").update({ status: "expired" }).eq("id", room.id).eq("status", "waiting");
          return json({ error: "Bu davetin süresi dolmuş." }, 410);
        }
        const { data, error } = await admin.rpc("veyra_join_private_room", { p_room_id: room.id, p_guest_id: userId });
        if (error) return json({ error: error.message.includes("active game") ? "Oyunculardan birinin devam eden maçı var." : "Odaya katılınamadı: " + error.message }, 409);
        return json(data);
      }

      if (action === "private_room_snapshot") {
        const roomId = String(body.room_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(roomId)) return json({ error: "Geçersiz oda." }, 400);
        const { data: room, error } = await admin.from("private_game_rooms")
          .select("id,host_id,guest_id,status,game_id,time_control_seconds,increment_seconds,expires_at,created_at,joined_at")
          .eq("id", roomId).maybeSingle();
        if (error || !room) return json({ error: "Oda bulunamadı." }, 404);
        if (room.host_id !== userId && room.guest_id !== userId) return json({ error: "Bu odanın katılımcısı değilsin." }, 403);
        return json({ room });
      }

      if (action === "cancel_private_room") {
        const roomId = String(body.room_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(roomId)) return json({ error: "Geçersiz oda." }, 400);
        const { data, error } = await admin.from("private_game_rooms").update({ status: "cancelled" })
          .eq("id", roomId).eq("host_id", userId).eq("status", "waiting")
          .select("id,status").maybeSingle();
        if (error) return json({ error: "Oda iptal edilemedi." }, 400);
        if (!data) return json({ error: "Oda artık beklemede değil veya sana ait değil." }, 409);
        return json({ cancelled: true });
      }

      if (action === "join_queue") {
        const timeControl = Number(body.time_control_seconds);
        const increment = Number(body.increment_seconds ?? 0);
        const rated = body.rated !== false;
        const ratingRange = Number(body.rating_range ?? 500);
        if (!Number.isInteger(ratingRange) || ratingRange < 100 || ratingRange > 2000) return json({ error: "Invalid rating range." }, 400);

        if (!Number.isInteger(timeControl) || timeControl < 10 || timeControl > 86400 ||
            !Number.isInteger(increment) || increment < 0 || increment > 120) {
          return json({ error: "Invalid time control." }, 400);
        }

        const effectiveSeconds = timeControl + increment * 40;
        const ratingColumn = effectiveSeconds <= 180
          ? "rating_bullet"
          : effectiveSeconds < 600
            ? "rating_blitz"
            : effectiveSeconds <= 1800
              ? "rating_rapid"
              : "rating_classical";

        const { data: profile, error: profileError } = await admin
          .from("profiles")
          .select("rating_bullet,rating_blitz,rating_rapid,rating_classical")
          .eq("id", userId)
          .single();

        if (profileError || !profile) return json({ error: "Player profile not found." }, 404);

        const rating = Number(profile[ratingColumn] ?? 1200);
        const { data, error } = await admin.rpc("veyra_join_matchmaking", {
          p_user_id: userId,
          p_time_control_seconds: timeControl,
          p_increment_seconds: increment,
          p_rated: rated,
          p_rating_snapshot: rating,
          p_rating_range: ratingRange,
        });

        if (error) return json({ error: "Could not join matchmaking.", detail: error.message }, 400);
        return json(data);
      }

      if (action === "leave_queue") {
        const { data, error } = await admin.rpc("veyra_leave_matchmaking", {
          p_user_id: userId,
        });
        if (error) return json({ error: "Could not leave matchmaking." }, 400);
        return json(data);
      }

      if (action === "request_rematch") {
        const gameId = String(body.game_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(gameId)) return json({ error: "Invalid game id." }, 400);
        const { data: previous, error: lookupError } = await admin
          .from("games")
          .select("id,white_player_id,black_player_id,status,time_control_seconds,increment_seconds,rated")
          .eq("id", gameId)
          .maybeSingle();
        if (lookupError || !previous) return json({ error: "Previous game not found." }, 404);
        if (previous.status !== "completed") return json({ error: "Rematch is available after the game ends." }, 409);
        if (![previous.white_player_id, previous.black_player_id].includes(userId)) return json({ error: "Only a player from this game can request a rematch." }, 403);
        const opponentId = previous.white_player_id === userId ? previous.black_player_id : previous.white_player_id;
        const { data: pending, error: pendingError } = await admin
          .from("game_challenges")
          .select("id")
          .eq("challenger_id", userId)
          .eq("opponent_id", opponentId)
          .eq("status", "pending")
          .limit(1)
          .maybeSingle();
        if (pendingError) return json({ error: "Could not check pending rematches." }, 400);
        if (pending) return json({ sent: true, challenge_id: pending.id, already_pending: true });
        const { data: challenge, error: insertError } = await admin
          .from("game_challenges")
          .insert({
            challenger_id: userId,
            opponent_id: opponentId,
            time_control_seconds: previous.time_control_seconds,
            increment_seconds: previous.increment_seconds,
            rated: previous.rated,
          })
          .select("id")
          .single();
        if (insertError) return json({ error: "Could not send rematch request.", detail: insertError.message }, 400);
        return json({ sent: true, challenge_id: challenge.id });
      }

      if (["resign_game", "offer_draw", "respond_draw"].includes(action)) {
        const gameId = String(body.game_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(gameId)) return json({ error: "Invalid game id." }, 400);

        const { data: activeGame, error: activeGameError } = await admin
          .from("games")
          .select("id,white_player_id,black_player_id,status,current_fen,white_clock_ms,black_clock_ms,time_control_seconds,started_at,last_move_at")
          .eq("id", gameId)
          .maybeSingle();
        if (activeGameError || !activeGame) return json({ error: "Game not found." }, 404);
        if (activeGame.status !== "in_progress") return json({ error: "Game is not active." }, 409);
        if (![activeGame.white_player_id, activeGame.black_player_id].includes(userId)) return json({ error: "Only a player in this game can use these controls." }, 403);

        const liveChess = new Chess(activeGame.current_fen);
        const runningSide = liveChess.turn();
        const runningPlayerId = runningSide === "w" ? activeGame.white_player_id : activeGame.black_player_id;
        const initialClock = Number(runningSide === "w" ? activeGame.white_clock_ms : activeGame.black_clock_ms) || Number(activeGame.time_control_seconds) * 1000;
        const elapsedMs = Math.max(0, Date.now() - new Date(activeGame.last_move_at ?? activeGame.started_at).getTime());
        if (initialClock - elapsedMs <= 0) {
          const timeoutResult = liveChess.isInsufficientMaterial()
            ? "1/2-1/2"
            : runningSide === "w" ? "0-1" : "1-0";
          const { data, error } = await admin.rpc("veyra_flag_timeout_v2", {
            p_game_id: gameId,
            p_player_id: runningPlayerId,
            p_expected_fen: activeGame.current_fen,
            p_result: timeoutResult,
          });
          if (error) return json({ error: "The clock expired and timeout could not be finalized.", detail: error.message }, 409);
          return json({ ...data, timed_out_before_action: true }, 409);
        }

        if (action === "resign_game") {
          const { data, error } = await admin.rpc("veyra_resign_game", {
            p_game_id: gameId,
            p_player_id: userId,
          });
          if (error) return json({ error: "Could not resign this game.", detail: error.message }, 409);
          return json(data);
        }

        if (action === "offer_draw") {
          const { data, error } = await admin.rpc("veyra_offer_draw", {
            p_game_id: gameId,
            p_player_id: userId,
          });
          if (error) return json({ error: "Could not offer a draw.", detail: error.message }, 409);
          return json(data);
        }

        if (typeof body.accept !== "boolean") return json({ error: "Draw response must be accept or decline." }, 400);
        const { data, error } = await admin.rpc("veyra_respond_draw", {
          p_game_id: gameId,
          p_player_id: userId,
          p_accept: body.accept,
        });
        if (error) return json({ error: "Could not respond to draw offer.", detail: error.message }, 409);
        return json(data);
      }

      if (action === "claim_timeout") {
        const gameId = String(body.game_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(gameId)) return json({ error: "Invalid game id." }, 400);

        const { data: game, error: gameError } = await admin
          .from("games")
          .select("id,white_player_id,black_player_id,status,current_fen,white_clock_ms,black_clock_ms,time_control_seconds,started_at,last_move_at")
          .eq("id", gameId)
          .maybeSingle();
        if (gameError || !game) return json({ error: "Game not found." }, 404);
        if (game.status !== "in_progress") return json({ status: game.status, result: game.result ?? null });

        const chess = new Chess(game.current_fen);
        const side = chess.turn();
        const isWhite = game.white_player_id === userId;
        const isBlack = game.black_player_id === userId;
        if ((!isWhite && !isBlack) || (side === "w" && !isWhite) || (side === "b" && !isBlack)) {
          return json({ error: "Only the player whose clock is running can claim timeout." }, 403);
        }

        const rawClock = side === "w" ? game.white_clock_ms : game.black_clock_ms;
        const initialClock = rawClock == null ? Number(game.time_control_seconds ?? 300) * 1000 : Number(rawClock);
        const elapsedMs = Math.max(0, Date.now() - new Date(game.last_move_at ?? game.started_at).getTime());
        const remainingMs = initialClock - elapsedMs;
        if (remainingMs > 0) return json({ status: "active", remaining_ms: Math.ceil(remainingMs) });

        const result = chess.isInsufficientMaterial()
          ? "1/2-1/2"
          : side === "w" ? "0-1" : "1-0";
        const { data, error } = await admin.rpc("veyra_flag_timeout_v2", {
          p_game_id: gameId,
          p_player_id: userId,
          p_expected_fen: game.current_fen,
          p_result: result,
        });
        if (error) return json({ error: "Could not finalize timeout.", detail: error.message }, 409);
        return json(data);
      }

      if (action === "submit_move") {
        const gameId = String(body.game_id ?? "");
        const uci = String(body.uci ?? "").toLowerCase();
        if (!/^[0-9a-f-]{36}$/i.test(gameId) || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
          return json({ error: "Invalid game or move format." }, 400);
        }

        const { data: game, error: gameError } = await admin
          .from("games")
          .select("id,white_player_id,black_player_id,status,current_fen,pgn,increment_seconds,white_clock_ms,black_clock_ms,started_at,last_move_at")
          .eq("id", gameId)
          .maybeSingle();

        if (gameError || !game) return json({ error: "Game not found." }, 404);
        if (game.status !== "in_progress") return json({ error: "Game is not active." }, 409);

        const chess = new Chess(game.current_fen);
        const side = chess.turn();
        const isWhite = game.white_player_id === userId;
        const isBlack = game.black_player_id === userId;
        if ((!isWhite && !isBlack) || (side === "w" && !isWhite) || (side === "b" && !isBlack)) {
          return json({ error: "It is not your turn." }, 403);
        }

        const [from, to, promotion] = [uci.slice(0, 2), uci.slice(2, 4), uci[4]];
        const rawClock = side === "w" ? game.white_clock_ms : game.black_clock_ms;
        const initialClock = rawClock == null ? Number(game.time_control_seconds ?? 300) * 1000 : Number(rawClock);
        const moveStartedAt = game.last_move_at ?? game.started_at;
        const elapsedMs = Math.max(0, Date.now() - new Date(moveStartedAt).getTime());
        const remainingMs = initialClock - elapsedMs;

        if (remainingMs <= 0) {
          const timeoutResult = chess.isInsufficientMaterial()
            ? "1/2-1/2"
            : side === "w" ? "0-1" : "1-0";
          const { data, error } = await admin.rpc("veyra_flag_timeout_v2", {
            p_game_id: gameId,
            p_player_id: userId,
            p_expected_fen: game.current_fen,
            p_result: timeoutResult,
          });
          if (error) return json({ error: "Could not finalize timeout." }, 409);
          return json(data, 200);
        }

        let move;
        try {
          move = chess.move({ from, to, ...(promotion ? { promotion } : {}) });
        } catch {
          return json({ error: "Illegal chess move." }, 400);
        }
        if (!move) return json({ error: "Illegal chess move." }, 400);

        let result: string | null = null;
        let termination: string | null = null;
        if (chess.isCheckmate()) {
          result = chess.turn() === "b" ? "1-0" : "0-1";
          termination = "checkmate";
        } else if (chess.isDraw()) {
          result = "1/2-1/2";
          termination = chess.isStalemate() ? "stalemate" : "draw";
        }

        const clockAfterMove = remainingMs + Number(game.increment_seconds) * 1000;
        const { data, error } = await admin.rpc("veyra_commit_move", {
          p_game_id: gameId,
          p_player_id: userId,
          p_expected_fen: game.current_fen,
          p_new_fen: chess.fen(),
          p_san: move.san,
          p_uci: move.from + move.to + (move.promotion ?? ""),
          p_pgn: chess.pgn(),
          p_clock_ms: clockAfterMove,
          p_result: result,
          p_termination: termination,
        });

        if (error) return json({ error: "Move rejected; refresh the game state.", detail: error.message }, 409);
        return json(data);
      }


      if (action === "tournament_create") {
        const name = String(body.name ?? "").trim();
        const description = String(body.description ?? "").trim();
        const seconds = Number(body.time_control_seconds ?? 300);
        const increment = Number(body.increment_seconds ?? 0);
        const maxPlayers = Number(body.max_players ?? 32);
        const rounds = Number(body.rounds_total ?? 5);
        if (name.length < 4 || name.length > 48 || description.length > 240 ||
            !Number.isInteger(seconds) || seconds < 30 || seconds > 86400 ||
            !Number.isInteger(increment) || increment < 0 || increment > 120 ||
            !Number.isInteger(maxPlayers) || maxPlayers < 4 || maxPlayers > 128 ||
            !Number.isInteger(rounds) || rounds < 2 || rounds > 9) {
          return json({ error: "Turnuva ayarları geçersiz." }, 400);
        }
        const { data: profile, error: profileError } = await admin.from("profiles")
          .select("rating_blitz,rating_rapid").eq("id", userId).maybeSingle();
        if (profileError || !profile) return json({ error: "Oyuncu profili bulunamadı." }, 404);
        const { data: tournament, error } = await admin.from("tournaments").insert({
          name, description, host_id: userId, time_control_seconds: seconds,
          increment_seconds: increment, max_players: maxPlayers, rounds_total: rounds
        }).select("*").single();
        if (error || !tournament) return json({ error: "Turnuva oluşturulamadı.", detail: error?.message }, 400);
        const { error: joinError } = await admin.from("tournament_players").insert({
          tournament_id: tournament.id, user_id: userId,
          rating_snapshot: seconds >= 600 ? profile.rating_rapid : profile.rating_blitz
        });
        if (joinError) {
          await admin.from("tournaments").delete().eq("id", tournament.id);
          return json({ error: "Turnuva sahibi kaydedilemedi." }, 400);
        }
        return json({ tournament });
      }

      if (action === "tournament_join") {
        const tournamentId = String(body.tournament_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(tournamentId)) return json({ error: "Turnuva kimliği geçersiz." }, 400);
        const { data: tournament, error: tournamentError } = await admin.from("tournaments")
          .select("id,time_control_seconds").eq("id", tournamentId).maybeSingle();
        if (tournamentError || !tournament) return json({ error: "Turnuva bulunamadı." }, 404);
        const { data: profile, error: profileError } = await admin.from("profiles")
          .select("rating_blitz,rating_rapid").eq("id", userId).maybeSingle();
        if (profileError || !profile) return json({ error: "Oyuncu profili bulunamadı." }, 404);
        const rating = tournament.time_control_seconds >= 600 ? profile.rating_rapid : profile.rating_blitz;
        const { data: joined, error: joinError } = await admin.rpc("veyra_join_tournament", {
          p_tournament_id: tournamentId, p_user_id: userId, p_rating: rating
        });
        if (joinError) return json({ error: "Turnuvaya katılım kaydedilemedi.", detail: joinError.message }, 400);
        if (!joined?.ok) {
          const messages: Record<string,string> = {
            not_found:"Turnuva bulunamadı.", closed:"Bu turnuvaya kayıt kapandı.",
            already_joined:"Bu turnuvaya zaten kayıtlısın.", full:"Turnuva kontenjanı doldu."
          };
          return json({ error: messages[joined?.reason] ?? "Turnuvaya katılamadın." }, 409);
        }
        return json({ joined: true });
      }

      if (action === "tournament_leave") {
        const tournamentId = String(body.tournament_id ?? "");
        const { data: tournament } = await admin.from("tournaments").select("status,host_id").eq("id", tournamentId).maybeSingle();
        if (!tournament || tournament.status !== "registration" || tournament.host_id === userId) {
          return json({ error: "Bu turnuvadan ayrılamazsın." }, 409);
        }
        const { error } = await admin.from("tournament_players").delete().eq("tournament_id", tournamentId).eq("user_id", userId);
        if (error) return json({ error: "Turnuvadan ayrılamadın." }, 400);
        return json({ left: true });
      }

      if (action === "tournament_snapshot") {
        const tournamentId = String(body.tournament_id ?? "");
        const now = new Date().toISOString();
        if (tournamentId) {
          const { data: tournamentForScores } = await admin.from("tournaments").select("current_round,rounds_total,status")
            .eq("id", tournamentId).maybeSingle();
          if (tournamentForScores?.status === "active" && tournamentForScores.current_round > 0) {
            const { data: allMatches } = await admin.from("tournament_matches")
              .select("white_player_id,black_player_id,result,game_id").eq("tournament_id", tournamentId);
            const gameIds = (allMatches ?? []).map((m: {game_id:string|null}) => m.game_id).filter(Boolean);
            const { data: allGames } = gameIds.length
              ? await admin.from("games").select("id,result,status").in("id", gameIds)
              : { data: [] };
            const gameMap = new Map((allGames ?? []).map((g: {id:string;result:string|null;status:string}) => [g.id,g]));
            const stats = new Map<string,{score:number;wins:number;draws:number;losses:number;opponents:string[];byes:number}>();
            for (const m of allMatches ?? []) {
              if (!m.white_player_id) continue;
              const whiteId=m.white_player_id;
              if (!stats.has(whiteId)) stats.set(whiteId,{score:0,wins:0,draws:0,losses:0,opponents:[],byes:0});
              if (m.result==="bye") { const p=stats.get(whiteId)!;p.score+=1;p.wins++;p.byes++;continue; }
              if (!m.black_player_id || !m.game_id) continue;
              const game=gameMap.get(m.game_id);
              if (!game || game.status!=="completed" || !game.result) continue;
              if (!stats.has(m.black_player_id)) stats.set(m.black_player_id,{score:0,wins:0,draws:0,losses:0,opponents:[],byes:0});
              const white=stats.get(whiteId)!;const black=stats.get(m.black_player_id)!;
              white.opponents.push(m.black_player_id);black.opponents.push(whiteId);
              if(game.result==="1-0"){white.score++;white.wins++;black.losses++;}
              else if(game.result==="0-1"){black.score++;black.wins++;white.losses++;}
              else{white.score+=0.5;black.score+=0.5;white.draws++;black.draws++;}
            }
            const { data: registered } = await admin.from("tournament_players").select("user_id").eq("tournament_id",tournamentId);
            for (const p of registered ?? []) {
              const stat=stats.get(p.user_id)??{score:0,wins:0,draws:0,losses:0,opponents:[],byes:0};
              const buchholz=stat.opponents.reduce((sum,id)=>sum+(stats.get(id)?.score??0),0);
              await admin.from("tournament_players").update({score:stat.score,wins:stat.wins,draws:stat.draws,losses:stat.losses,byes:stat.byes,buchholz})
                .eq("tournament_id",tournamentId).eq("user_id",p.user_id);
            }
            const gamesFinished=(allMatches??[]).filter((m: {result:string|null;game_id:string|null})=>m.result==="bye"||!!(m.game_id&&gameMap.get(m.game_id)?.status==="completed")).length;
            if(tournamentForScores.current_round>=tournamentForScores.rounds_total && gamesFinished===(allMatches??[]).length) {
              await admin.from("tournaments").update({status:"completed",finished_at:now}).eq("id",tournamentId).eq("status","active");
            }
          }
        }
        if (tournamentId) {
          const { data: finishedTournament } = await admin.from("tournaments").select("status,finished_at")
            .eq("id",tournamentId).maybeSingle();
          if (finishedTournament?.status === "completed") {
            const { data: finalPlayers } = await admin.from("tournament_players").select("user_id,score,buchholz")
              .eq("tournament_id",tournamentId).order("score",{ascending:false}).order("buchholz",{ascending:false});
            const completedAt=finishedTournament.finished_at??now;
            const date=new Date(completedAt);
            const seasonKey=date.getUTCFullYear()+"-Q"+(Math.floor(date.getUTCMonth()/3)+1);
            const results=(finalPlayers??[]).map((p: {user_id:string;score:number;buchholz:number},index:number)=>({
              tournament_id:tournamentId,user_id:p.user_id,season_key:seasonKey,placement:index+1,
              score:p.score,buchholz:p.buchholz,award_points:index===0?30:index===1?18:index===2?12:3,
              trophy:index===0?"champion":index===1?"silver":index===2?"bronze":"participant",
              completed_at:completedAt
            }));
            if(results.length) {
              const {error:archiveError}=await admin.from("tournament_results").upsert(results,{onConflict:"tournament_id,user_id"});
              if(archiveError) return json({error:"Turnuva sonuçları arşive kaydedilemedi."},400);
            }
          }
        }
        const currentDate=new Date();
        const currentSeason=currentDate.getUTCFullYear()+"-Q"+(Math.floor(currentDate.getUTCMonth()/3)+1);
        const {data:seasonRows}=await admin.from("tournament_results").select("user_id,award_points,placement,tournament_id,trophy")
          .eq("season_key",currentSeason).limit(5000);
        const seasonMap=new Map<string,{points:number;events:number;championships:number;podiums:number}>();
        for(const row of seasonRows??[]){
          const v=seasonMap.get(row.user_id)??{points:0,events:0,championships:0,podiums:0};
          v.points+=row.award_points;v.events++;if(row.placement===1)v.championships++;if(row.placement<=3)v.podiums++;
          seasonMap.set(row.user_id,v);
        }
        const seasonIds=[...seasonMap.keys()];
        const {data:seasonProfiles}=seasonIds.length
          ?await admin.from("profiles").select("id,username,display_name,avatar_url").in("id",seasonIds)
          :{data:[]};
        const seasonProfileMap=new Map((seasonProfiles??[]).map((p: {id:string})=>[p.id,p]));
        const seasonStandings=[...seasonMap.entries()].map(([id,v])=>({user_id:id,...v,profile:seasonProfileMap.get(id)??null}))
          .sort((a,b)=>b.points-a.points||b.championships-a.championships||b.podiums-a.podiums).slice(0,50);
        const {data:hallRows}=await admin.from("tournament_results").select("user_id,tournament_id,placement,score,award_points,trophy,completed_at")
          .eq("placement",1).order("completed_at",{ascending:false}).limit(20);
        const hallIds=[...new Set((hallRows??[]).map((r: {user_id:string})=>r.user_id))];
        const hallTournamentIds=[...new Set((hallRows??[]).map((r: {tournament_id:string})=>r.tournament_id))];
        const [{data:hallProfiles},{data:hallTournaments}]=await Promise.all([
          hallIds.length?admin.from("profiles").select("id,username,display_name,avatar_url").in("id",hallIds):Promise.resolve({data:[]}),
          hallTournamentIds.length?admin.from("tournaments").select("id,name").in("id",hallTournamentIds):Promise.resolve({data:[]})
        ]);
        const hallProfileMap=new Map((hallProfiles??[]).map((p: {id:string})=>[p.id,p]));
        const hallTournamentMap=new Map((hallTournaments??[]).map((t: {id:string})=>[t.id,t]));
        const hallOfFame=(hallRows??[]).map((r: {user_id:string;tournament_id:string;placement:number;score:number;award_points:number;trophy:string;completed_at:string})=>({
          ...r,profile:hallProfileMap.get(r.user_id)??null,tournament:hallTournamentMap.get(r.tournament_id)??null
        }));
        const { data: tournaments, error: listError } = await admin.from("tournaments")
          .select("id,name,description,host_id,status,time_control_seconds,increment_seconds,max_players,rounds_total,current_round,created_at,started_at,finished_at")
          .in("status", ["registration","active","completed"]).order("created_at", { ascending: false }).limit(50);
        if (listError) return json({ error: "Turnuvalar yüklenemedi." }, 400);
        if (!tournamentId) return json({ tournaments: tournaments ?? [], season_key: currentSeason, season_standings: seasonStandings, hall_of_fame: hallOfFame });
        const { data: tournament, error: tournamentError } = await admin.from("tournaments")
          .select("*").eq("id", tournamentId).maybeSingle();
        if (tournamentError || !tournament) return json({ error: "Turnuva bulunamadı." }, 404);
        const { data: players, error: playersError } = await admin.from("tournament_players")
          .select("*").eq("tournament_id", tournamentId).order("score", { ascending: false })
          .order("buchholz", { ascending: false }).order("rating_snapshot", { ascending: false });
        if (playersError) return json({ error: "Puan tablosu yüklenemedi." }, 400);
        const ids = [...new Set((players ?? []).map((p: {user_id:string}) => p.user_id))];
        const { data: profiles } = ids.length
          ? await admin.from("profiles").select("id,username,display_name,avatar_url").in("id", ids)
          : { data: [] };
        const { data: matches, error: matchesError } = await admin.from("tournament_matches")
          .select("id,round_number,white_player_id,black_player_id,game_id,result,created_at")
          .eq("tournament_id", tournamentId).order("round_number").order("created_at");
        if (matchesError) return json({ error: "Tur maçları yüklenemedi." }, 400);
        const matchGameIds=(matches??[]).map((m: {game_id:string|null})=>m.game_id).filter(Boolean);
        const { data: matchGames } = matchGameIds.length
          ? await admin.from("games").select("id,status,result").in("id",matchGameIds)
          : { data: [] };
        const matchGameMap=new Map((matchGames??[]).map((g: {id:string;status:string;result:string|null})=>[g.id,g]));
        const enrichedMatches=(matches??[]).map((m: {game_id:string|null;[key:string]:unknown})=>({
          ...m,game_status:m.game_id?matchGameMap.get(m.game_id)?.status??null:null,
          game_result:m.game_id?matchGameMap.get(m.game_id)?.result??null:null
        }));
        const {data: tournamentResults}=await admin.from("tournament_results").select("placement,score,buchholz,award_points,trophy,completed_at,season_key").eq("tournament_id",tournamentId).order("placement");
        return json({ tournaments: tournaments ?? [], tournament, players: players ?? [], profiles: profiles ?? [], matches: enrichedMatches, tournament_results:tournamentResults??[], season_key:currentSeason, season_standings:seasonStandings, hall_of_fame:hallOfFame, user_id: userId });
      }

      if (action === "tournament_start_round") {
        const tournamentId = String(body.tournament_id ?? "");
        const { data: tournament, error: tournamentError } = await admin.from("tournaments").select("*")
          .eq("id", tournamentId).maybeSingle();
        if (tournamentError || !tournament) return json({ error: "Turnuva bulunamadı." }, 404);
        if (tournament.host_id !== userId) return json({ error: "Yalnızca turnuva sahibi tur başlatabilir." }, 403);
        if (!["registration","active"].includes(tournament.status)) return json({ error: "Turnuva başlatılamaz." }, 409);
        const nextRound = Number(tournament.current_round) + 1;
        if (nextRound > tournament.rounds_total) return json({ error: "Turnuvadaki tüm turlar tamamlandı." }, 409);
        const { data: existingMatches } = await admin.from("tournament_matches").select("id,round_number,game_id,result")
          .eq("tournament_id", tournamentId).eq("round_number", tournament.current_round);
        if (tournament.current_round > 0 && (existingMatches ?? []).some((m: {game_id:string|null;result:string|null}) => !m.game_id && m.result !== "bye")) {
          return json({ error: "Önceki turun sonuçları henüz tamamlanmadı." }, 409);
        }
        if (tournament.current_round > 0) {
          const ids = (existingMatches ?? []).map((m: {game_id:string|null}) => m.game_id).filter(Boolean);
          if (ids.length) {
            const { data: games } = await admin.from("games").select("id,status,result").in("id", ids);
            if ((games ?? []).some((g: {status:string}) => g.status !== "completed")) {
              return json({ error: "Önce tüm maçların bitmesini bekle." }, 409);
            }
            const { data: allMatches } = await admin.from("tournament_matches").select("white_player_id,black_player_id,result,game_id")
              .eq("tournament_id", tournamentId);
            const { data: allGames } = await admin.from("games").select("id,result,status").in("id", (allMatches ?? []).map((m: {game_id:string|null})=>m.game_id).filter(Boolean));
            const gameMap = new Map((allGames ?? []).map((g: {id:string;result:string|null;status:string})=>[g.id,g]));
            const points = new Map<string,{score:number;wins:number;draws:number;losses:number;opponents:string[];byes:number}>();
            for (const match of allMatches ?? []) {
              if (!match.white_player_id || !match.black_player_id) continue;
              const game = match.game_id ? gameMap.get(match.game_id) : null;
              if (!game || game.status !== "completed" || !game.result) continue;
              for (const id of [match.white_player_id,match.black_player_id]) if (!points.has(id)) points.set(id,{score:0,wins:0,draws:0,losses:0,opponents:[],byes:0});
              const white=points.get(match.white_player_id)!; const black=points.get(match.black_player_id)!;
              white.opponents.push(match.black_player_id); black.opponents.push(match.white_player_id);
              if (game.result==="1-0") {white.score+=1;white.wins++;black.losses++;}
              else if (game.result==="0-1") {black.score+=1;black.wins++;white.losses++;}
              else {white.score+=0.5;black.score+=0.5;white.draws++;black.draws++;}
            }
            for (const match of allMatches ?? []) if (match.result==="bye" && match.white_player_id) {
              const p=points.get(match.white_player_id)??{score:0,wins:0,draws:0,losses:0,opponents:[],byes:0};
              p.score+=1;p.wins++;p.byes++;points.set(match.white_player_id,p);
            }
            const playerRows = (await admin.from("tournament_players").select("user_id").eq("tournament_id",tournamentId)).data ?? [];
            for (const p of playerRows) {
              const stat=points.get(p.user_id)??{score:0,wins:0,draws:0,losses:0,opponents:[],byes:0};
              const buchholz=stat.opponents.reduce((sum,id)=>sum+(points.get(id)?.score??0),0);
              await admin.from("tournament_players").update({score:stat.score,wins:stat.wins,draws:stat.draws,losses:stat.losses,byes:stat.byes,buchholz}).eq("tournament_id",tournamentId).eq("user_id",p.user_id);
            }
          }
        }
        const { data: players, error: playersError } = await admin.from("tournament_players").select("user_id,score,rating_snapshot,byes")
          .eq("tournament_id", tournamentId).order("score",{ascending:false}).order("rating_snapshot",{ascending:false});
        if (playersError || !players || players.length < 4) return json({ error: "Turnuvayı başlatmak için en az 4 oyuncu gerekli." }, 409);
        const participantIds=players.map((p: {user_id:string})=>p.user_id);
        const { data: activeGames, error: activeGamesError } = await admin.from("games")
          .select("id,white_player_id,black_player_id").eq("status","in_progress").limit(200);
        if (activeGamesError) return json({ error: "Oyuncuların aktif maçları kontrol edilemedi." }, 400);
        const activeConflict=(activeGames??[]).find((g: {white_player_id:string;black_player_id:string})=>
          participantIds.includes(g.white_player_id)||participantIds.includes(g.black_player_id));
        if (activeConflict) return json({ error: "Turnuva turunu başlatmadan önce katılımcıların devam eden maçlarını bitirmesi gerekiyor." }, 409);
        const { data: pastMatches } = await admin.from("tournament_matches").select("white_player_id,black_player_id")
          .eq("tournament_id", tournamentId);
        const played = new Set((pastMatches ?? []).filter((m: {white_player_id:string|null;black_player_id:string|null})=>m.white_player_id&&m.black_player_id)
          .map((m: {white_player_id:string;black_player_id:string})=>[m.white_player_id,m.black_player_id].sort().join(":")));
        const pool = players.slice();
        const pairings: Array<{white:string;black:string}> = [];
        let bye: string | null = null;
        if (pool.length % 2) {
          const eligible = pool.slice().reverse().find((p: {byes:number})=>p.byes===0) ?? pool[pool.length-1];
          bye = eligible.user_id;
          pool.splice(pool.findIndex((p: {user_id:string})=>p.user_id===bye),1);
        }
        while (pool.length >= 2) {
          const first = pool.shift()!;
          let partnerIndex = pool.findIndex((candidate: {user_id:string})=>!played.has([first.user_id,candidate.user_id].sort().join(":")));
          if (partnerIndex < 0) partnerIndex = 0;
          const second = pool.splice(partnerIndex,1)[0];
          pairings.push({white:first.user_id,black:second.user_id});
        }
        for (const pair of pairings) {
          const { data: game, error: gameError } = await admin.from("games").insert({
            white_player_id:pair.white,black_player_id:pair.black,status:"in_progress",
            time_control_seconds:tournament.time_control_seconds,increment_seconds:tournament.increment_seconds,
            rated:false,white_clock_ms:tournament.time_control_seconds*1000,black_clock_ms:tournament.time_control_seconds*1000
          }).select("id").single();
          if (gameError || !game) return json({ error: "Tur maçlarından biri oluşturulamadı.", detail: gameError?.message }, 500);
          const { error: matchError } = await admin.from("tournament_matches").insert({
            tournament_id:tournamentId,round_number:nextRound,white_player_id:pair.white,black_player_id:pair.black,game_id:game.id
          });
          if (matchError) return json({ error: "Tur eşleşmesi kaydedilemedi.", detail: matchError.message }, 500);
        }
        if (bye) {
          await admin.from("tournament_matches").insert({tournament_id:tournamentId,round_number:nextRound,white_player_id:bye,result:"bye"});
          const { data: player } = await admin.from("tournament_players").select("byes").eq("tournament_id",tournamentId).eq("user_id",bye).single();
          await admin.from("tournament_players").update({byes:(player?.byes??0)+1}).eq("tournament_id",tournamentId).eq("user_id",bye);
        }
        const finalStatus = nextRound===tournament.rounds_total ? "active" : "active";
        await admin.from("tournaments").update({status:finalStatus,current_round:nextRound,started_at:tournament.started_at??new Date().toISOString()}).eq("id",tournamentId);
        return json({ started:true,round:nextRound,pairings:pairings.length,bye });
      }

      if (action === "tournament_my_match") {
        const tournamentId = String(body.tournament_id ?? "");
        const { data: matches } = await admin.from("tournament_matches").select("round_number,game_id,white_player_id,black_player_id")
          .eq("tournament_id",tournamentId).or("white_player_id.eq."+userId+",black_player_id.eq."+userId)
          .order("round_number",{ascending:false}).limit(1);
        const match = matches?.[0];
        if (!match?.game_id) return json({ match: null });
        const { data: game } = await admin.from("games").select("id,status,result").eq("id",match.game_id).maybeSingle();
        return json({ match: { ...match, game } });
      }

      return json({ error: "Unknown action." }, 400);
    } catch (error) {
      console.error("veyra-game-api", error);
      if (error instanceof Error && error.message.startsWith("Bu özellik için")) return json({ error: error.message }, 403);
      return json({ error: "Unexpected server error." }, 500);
    }
  },
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  return await authenticatedHandler(req);
});
