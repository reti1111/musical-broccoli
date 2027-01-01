import { withSupabase } from "npm:@supabase/server@1";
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
  if (await isTournamentParticipant(gameId, userId)) return { game, isPlayer: false, allowed: true };
  const { data: friendship, error: friendshipError } = await admin.from("friendships").select("id")
    .or("and(requester_id.eq." + userId + ",addressee_id.eq." + game.white_player_id + "),and(requester_id.eq." + game.white_player_id + ",addressee_id.eq." + userId + "),and(requester_id.eq." + userId + ",addressee_id.eq." + game.black_player_id + "),and(requester_id.eq." + game.black_player_id + ",addressee_id.eq." + userId + ")")
    .eq("status", "accepted").limit(1).maybeSingle();
  return { game, isPlayer: false, allowed: !friendshipError && !!friendship };
}


async function recordAntiCheatEvent(userId: string, gameId: string | null, eventType: string, severity: number, evidence: Record<string, unknown> = {}) {
  const { error } = await admin.from("anti_cheat_events").insert({
    user_id: userId, game_id: gameId, event_type: eventType,
    severity: Math.max(0, Math.min(100, severity)), evidence
  });
  if (error) console.error("anti-cheat event could not be stored", error.message);
}

async function auditCompletedGameRecord(gameId: string, userId: string) {
  const { data: game, error } = await admin.from("games")
    .select("id,white_player_id,black_player_id,status,current_fen,pgn,result,time_control_seconds,increment_seconds,started_at")
    .eq("id", gameId).maybeSingle();
  if (error) throw error;
  if (!game) throw new Error("Maç bulunamadı.");
  if (game.white_player_id !== userId && game.black_player_id !== userId) throw new Error("Bu maçın oyuncusu değilsin.");
  if (game.status !== "completed") throw new Error("Güvenlik kontrolü yalnızca tamamlanmış maçlarda yapılabilir.");

  const pgn = String(game.pgn ?? "");
  const issues: string[] = [];
  let moveCount = 0;
  let pgnResult: string | null = null;
  let finalFenMatches: boolean | null = null;
  let moveLogMatches: boolean | null = null;
  let moveLogCount = 0;
  let fastMoveCount = 0;
  let medianThinkTimeMs: number | null = null;
  if (!pgn.trim()) {
    issues.push("Sunucuda PGN kaydı bulunamadı.");
  } else {
    try {
      const replay = new Chess();
      replay.loadPgn(pgn);
      const history = replay.history({ verbose: true });
      moveCount = history.length;
      const headers = replay.getHeaders();
      pgnResult = headers.Result && headers.Result !== "*" ? headers.Result : null;
      finalFenMatches = replay.fen() === String(game.current_fen ?? "");
      if (!finalFenMatches) issues.push("PGN son konumu ile sunucunun kayıtlı son konumu eşleşmiyor.");
      if (pgnResult && game.result && pgnResult !== game.result) issues.push("PGN sonuç etiketi ile sunucu maç sonucu eşleşmiyor.");

      const { data: moveRows, error: moveError } = await admin.from("game_moves")
        .select("ply,player_id,san,uci,fen_after,clock_ms,created_at")
        .eq("game_id", gameId).order("ply", { ascending: true });
      if (moveError) throw moveError;
      const rows = moveRows ?? [];
      moveLogCount = rows.length;
      moveLogMatches = rows.length === history.length;
      if (rows.length !== history.length) issues.push("Sunucu hamle günlüğü ile PGN hamle sayısı eşleşmiyor.");
      const expectedClock = { w: Number(game.time_control_seconds ?? 300) * 1000, b: Number(game.time_control_seconds ?? 300) * 1000 };
      const spent: number[] = [];
      for (let index = 0; index < Math.min(rows.length, history.length); index++) {
        const row = rows[index] as {ply:number;player_id:string;san:string;uci:string;fen_after:string;clock_ms:number|null;created_at:string};
        const move = history[index];
        const expectedUci = move.from + move.to + (move.promotion ?? "");
        const expectedPlayer = move.color === "w" ? game.white_player_id : game.black_player_id;
        const rowMatches = row.ply === index + 1 && row.player_id === expectedPlayer &&
          row.san === move.san && row.uci === expectedUci && row.fen_after === move.after;
        if (!rowMatches) {
          moveLogMatches = false;
          issues.push("Sunucu hamle günlüğünde PGN ile uyuşmayan kayıt bulundu.");
          break;
        }
        if (row.clock_ms != null && Number.isFinite(Number(row.clock_ms))) {
          const remaining = Number(row.clock_ms);
          const elapsed = Math.max(0, expectedClock[move.color] + Number(game.increment_seconds ?? 0) * 1000 - remaining);
          spent.push(elapsed);
          if (elapsed <= 150) fastMoveCount++;
          expectedClock[move.color] = remaining;
        }
      }
      if (spent.length) {
        const sorted = [...spent].sort((a,b)=>a-b);
        medianThinkTimeMs = Math.round(sorted[Math.floor(sorted.length/2)]);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("game_moves")) throw error;
      issues.push("Sunucuda saklanan PGN veya hamle günlüğü yeniden oynatılamadı.");
    }
  }
  const digest = pgn.trim()
    ? await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pgn))
    : null;
  const pgnSha256 = digest ? Array.from(new Uint8Array(digest)).map(value => value.toString(16).padStart(2, "0")).join("") : null;
  const auditStatus = !pgn.trim() ? "unavailable" : issues.length ? "integrity_warning" : "verified_record";
  const payload = {
    game_id: gameId, audited_by: userId, audit_status: auditStatus,
    engine_analysis_status: "not_run", pgn_sha256: pgnSha256, move_count: moveCount,
    pgn_result: pgnResult, stored_result: game.result, final_fen_matches: finalFenMatches,
    move_log_matches: moveLogMatches, move_log_count: moveLogCount, fast_move_count: fastMoveCount,
    median_think_time_ms: medianThinkTimeMs, issues, audited_at: new Date().toISOString()
  };
  const { data: audit, error: saveError } = await admin.from("anti_cheat_game_audits")
    .upsert(payload, { onConflict: "game_id" })
    .select("game_id,audit_status,engine_analysis_status,pgn_sha256,move_count,pgn_result,stored_result,final_fen_matches,move_log_matches,move_log_count,fast_move_count,median_think_time_ms,issues,audited_at")
    .single();
  if (saveError) throw saveError;
  return audit;
}

async function activeAntiCheatSanction(userId: string) {
  const now = new Date().toISOString();
  const { data, error } = await admin.from("anti_cheat_sanctions")
    .select("id,sanction_type,reason,starts_at,ends_at")
    .eq("user_id", userId).eq("status", "active").lte("starts_at", now)
    .or("ends_at.is.null,ends_at.gt." + now).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

async function isTournamentParticipant(gameId: string, userId: string) {
  const { data: match } = await admin.from("tournament_matches").select("tournament_id").eq("game_id", gameId).maybeSingle();
  if (!match) return false;
  const [{ data: player }, { data: tournament }] = await Promise.all([
    admin.from("tournament_players").select("user_id").eq("tournament_id", match.tournament_id).eq("user_id", userId).maybeSingle(),
    admin.from("tournaments").select("host_id").eq("id", match.tournament_id).maybeSingle()
  ]);
  return !!player || tournament?.host_id === userId;
}
function shiftPuzzleDay(day: string, offset: number) {
  const date = new Date(day + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}
async function dailyPuzzleStats(userId: string, dayKey: string) {
  const { data, error } = await admin.from("daily_puzzle_completions").select("puzzle_date")
    .eq("user_id", userId).order("puzzle_date", { ascending: true }).limit(730);
  if (error) throw error;
  const dates = (data ?? []).map((row: {puzzle_date:string}) => row.puzzle_date);
  const completed = new Set(dates);
  let streak = 0;
  let cursor = completed.has(dayKey) ? dayKey : shiftPuzzleDay(dayKey, -1);
  while (completed.has(cursor)) { streak++; cursor = shiftPuzzleDay(cursor, -1); }
  let longest = 0, run = 0, previous = "";
  for (const date of dates) {
    run = previous && shiftPuzzleDay(previous, 1) === date ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = date;
  }
  return { streak, longest_streak: longest, total_solved: dates.length, completed: completed.has(dayKey), solved_dates: dates };
}
function validatePuzzleDate(dayKey: string) {
  if (!/^202[67]-\d{2}-\d{2}$/.test(dayKey) || dayKey < "2026-01-01" || dayKey > "2027-12-31") return false;
  const requested = Date.parse(dayKey + "T00:00:00.000Z");
  const today = Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00.000Z");
  return Number.isFinite(requested) && Math.abs(requested - today) <= 86400000;
}

async function profileByUsername(username: string) {
  if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username)) throw new Error("Kullanıcı adı 3–24 karakter olmalı.");
  const { data, error } = await admin.from("profiles").select("id,username,display_name").eq("username", username.toLowerCase()).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Bu Veyra oyuncusu bulunamadı.");
  return data;
}

const authenticatedHandler = withSupabase(
  { auth: "none" },
  async (req) => {
    try {
      if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

      // Verify the caller's Supabase Auth JWT explicitly. The Edge gateway's
      // ES256 verification and the @supabase/server user wrapper were returning
      // 401 before this handler ran for valid anonymous sessions.
      const authorization = req.headers.get("Authorization") ?? "";
      const tokenMatch = authorization.match(/^Bearer\s+(.+)$/i);
      const accessToken = tokenMatch?.[1]?.trim();
      if (!accessToken) return json({ error: "Authentication required." }, 401);

      const { data: authData, error: authError } = await admin.auth.getUser(accessToken);
      const authenticatedUser = authData?.user;
      if (authError || !authenticatedUser) {
        console.warn("veyra-game-api auth rejected request", authError?.message ?? "No user returned");
        return json({ error: "Oturum doğrulanamadı. Lütfen Guest hesabınla yeniden giriş yap." }, 401);
      }

      const userId = authenticatedUser.id;
      const isAnonymousUser = authenticatedUser.is_anonymous === true;
      const body = await req.json();
      const action = body?.action;
      const guestAllowedActions = new Set([
        'join_queue','leave_queue','heartbeat_queue','submit_move','claim_timeout','resign_game','offer_draw','respond_draw','clock_sync',
        'audit_completed_game','engine_guard_submit','report_player','game_social_snapshot','send_game_chat','send_game_reaction',
        'tournament_public_snapshot','spectator_snapshot','social_snapshot'
      ]);
      if (isAnonymousUser && !guestAllowedActions.has(String(action))) {
        return json({ error: 'Bu işlem için kalıcı bir Veyra hesabı gerekli. Guest oturumu yalnızca çevrim içi maç özelliklerini kullanabilir.' }, 403);
      }

      if (action === "anti_cheat_snapshot") {
        const [sanction, reports, audits, engineReviews] = await Promise.all([
          activeAntiCheatSanction(userId),
          admin.from("anti_cheat_reports").select("id,status,created_at").eq("reporter_id", userId).order("created_at", { ascending: false }).limit(10),
          admin.from("anti_cheat_game_audits").select("game_id,audit_status,engine_analysis_status,move_count,move_log_matches,fast_move_count,median_think_time_ms,final_fen_matches,issues,audited_at").eq("audited_by", userId).order("audited_at", { ascending: false }).limit(10),
          admin.from("anti_cheat_engine_reviews").select("game_id,analyzed_player_id,engine_depth,analyzed_move_count,eligible_move_count,top1_matches,top3_matches,forced_moves,match_rate_percent,top3_match_rate_percent,average_centipawn_loss,median_centipawn_loss,longest_top1_streak,status,trust_level,created_at").eq("analyzed_by", userId).order("created_at", { ascending: false }).limit(10)
        ]);
        return json({ sanction, reports: reports.data ?? [], audits: audits.data ?? [], engine_reviews: engineReviews.data ?? [] });
      }

      if (action === "audit_completed_game") {
        const gameId = String(body.game_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(gameId)) return json({ error: "Geçersiz maç kimliği." }, 400);
        try {
          const audit = await auditCompletedGameRecord(gameId, userId);
          return json({ audit });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "Maç güvenlik kontrolü tamamlanamadı." }, 409);
        }
      }

      if (action === "engine_guard_submit") {
        const gameId = String(body.game_id ?? "");
        const engineDepth = Number(body.engine_depth ?? 8);
        const submittedMoves = body.moves;
        if (!/^[0-9a-f-]{36}$/i.test(gameId) || !Number.isInteger(engineDepth) || engineDepth < 6 || engineDepth > 12 || !Array.isArray(submittedMoves) || submittedMoves.length < 1 || submittedMoves.length > 240) {
          return json({ error: "Motor analizi verisi geçersiz veya izin verilen sınırın dışında." }, 400);
        }
        try {
          const audit = await auditCompletedGameRecord(gameId, userId);
          if (audit.audit_status !== "verified_record" || audit.move_log_matches !== true) {
            return json({ error: "Motor raporu için önce maç kaydının bütünlüğü doğrulanmalı." }, 409);
          }
          const { data: game, error: gameError } = await admin.from("games")
            .select("id,white_player_id,black_player_id,status")
            .eq("id", gameId).maybeSingle();
          if (gameError || !game || game.status !== "completed") return json({ error: "Tamamlanmış maç bulunamadı." }, 404);
          if (game.white_player_id !== userId && game.black_player_id !== userId) return json({ error: "Bu maçın oyuncusu değilsin." }, 403);
          const { data: rows, error: moveError } = await admin.from("game_moves")
            .select("ply,player_id,uci")
            .eq("game_id", gameId).order("ply", { ascending: true });
          if (moveError) throw moveError;
          if (!rows || rows.length !== submittedMoves.length) return json({ error: "Analiz edilen hamle sayısı sunucu kaydıyla eşleşmiyor." }, 409);

          const grouped = new Map<string, Array<Record<string, unknown>>>([
            [game.white_player_id, []], [game.black_player_id, []]
          ]);
          for (let index = 0; index < rows.length; index++) {
            const row = rows[index] as {ply:number;player_id:string;uci:string};
            const submitted = submittedMoves[index] as Record<string, unknown>;
            const ply = Number(submitted?.ply);
            const bestUci = String(submitted?.bestUci ?? "");
            const topCandidates = Array.isArray(submitted?.topCandidates) ? submitted.topCandidates.map(String).slice(0,3) : [];
            const lossCp = Number(submitted?.lossCp);
            const legalMoveCount = Number(submitted?.legalMoveCount);
            if (ply !== row.ply || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(row.uci) ||
                !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(bestUci) ||
                !topCandidates.length || topCandidates.some(move => !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) ||
                !Number.isFinite(lossCp) || lossCp < 0 || lossCp > 5000 ||
                !Number.isInteger(legalMoveCount) || legalMoveCount < 1 || legalMoveCount > 218) {
              return json({ error: "Analiz hamlelerinden biri doğrulanamadı." }, 400);
            }
            const top1Match = bestUci === row.uci;
            const top3Match = topCandidates.includes(row.uci);
            const forced = legalMoveCount <= 2;
            grouped.get(row.player_id)?.push({
              ply: row.ply, actual_uci: row.uci, best_uci: bestUci, top_candidates: topCandidates,
              loss_cp: Math.round(lossCp), legal_move_count: legalMoveCount,
              top1_match: top1Match, top3_match: top3Match, forced
            });
          }

          const saved = [];
          for (const [playerId, evidence] of grouped.entries()) {
            if (!evidence.length) continue;
            const eligible = evidence.filter(move => !move.forced);
            const top1Matches = eligible.filter(move => move.top1_match).length;
            const top3Matches = eligible.filter(move => move.top3_match).length;
            const losses = eligible.map(move => Number(move.loss_cp)).sort((a,b)=>a-b);
            const averageLoss = losses.length ? losses.reduce((sum,value)=>sum+value,0)/losses.length : 0;
            const medianLoss = losses.length ? losses[Math.floor(losses.length/2)] : 0;
            let streak = 0, longestStreak = 0;
            for (const move of eligible) {
              streak = move.top1_match ? streak + 1 : 0;
              longestStreak = Math.max(longestStreak, streak);
            }
            const payload = {
              game_id: gameId, analyzed_player_id: playerId, analyzed_by: userId,
              engine_version: "Stockfish 19 Lite", engine_depth: engineDepth,
              analysis_source: "client_stockfish_wasm", trust_level: "unverified_client",
              status: "triage_only", analyzed_move_count: evidence.length, eligible_move_count: eligible.length,
              top1_matches: top1Matches, top3_matches: top3Matches,
              forced_moves: evidence.length - eligible.length,
              match_rate_percent: eligible.length ? top1Matches * 100 / eligible.length : 0,
              top3_match_rate_percent: eligible.length ? top3Matches * 100 / eligible.length : 0,
              average_centipawn_loss: averageLoss, median_centipawn_loss: medianLoss,
              longest_top1_streak: longestStreak, evidence
            };
            const { data, error } = await admin.from("anti_cheat_engine_reviews")
              .upsert(payload, { onConflict: "game_id,analyzed_player_id" })
              .select("game_id,analyzed_player_id,engine_depth,analyzed_move_count,eligible_move_count,top1_matches,top3_matches,forced_moves,match_rate_percent,top3_match_rate_percent,average_centipawn_loss,median_centipawn_loss,longest_top1_streak,status,trust_level,created_at")
              .single();
            if (error) throw error;
            saved.push(data);
          }
          await admin.from("anti_cheat_game_audits").update({ engine_analysis_status: "completed" }).eq("game_id", gameId);
          return json({
            submitted: true, trust_level: "unverified_client", automatic_sanction: false,
            note: "Bu analiz tarayıcıda çalışan Stockfish tarafından üretildi. Sunucu hamleleri doğruladı ancak motor skorlarını bağımsız olarak yeniden hesaplamadı; sonuçlar yalnızca ön inceleme sinyalidir.",
            reviews: saved
          });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "Motor analizi kaydedilemedi." }, 409);
        }
      }

      if (action === "report_player") {
        const gameId = String(body.game_id ?? "");
        const reason = String(body.reason ?? "");
        const details = String(body.details ?? "").slice(0, 500);
        const allowedReasons = ["engine_assistance", "outside_assistance", "account_sharing", "suspicious_behavior", "other"];
        if (!/^[0-9a-f-]{36}$/i.test(gameId) || !allowedReasons.includes(reason)) return json({ error: "Geçersiz maç veya bildirim nedeni." }, 400);
        const { data: game, error: gameError } = await admin.from("games")
          .select("id,white_player_id,black_player_id").eq("id", gameId).maybeSingle();
        if (gameError || !game) return json({ error: "Maç bulunamadı." }, 404);
        const isWhite = game.white_player_id === userId;
        const isBlack = game.black_player_id === userId;
        if (!isWhite && !isBlack) return json({ error: "Yalnızca kendi oynadığın maçtaki rakibi bildirebilirsin." }, 403);
        const opponentId = isWhite ? game.black_player_id : game.white_player_id;
        const { data: report, error } = await admin.from("anti_cheat_reports").insert({
          game_id: gameId, reporter_id: userId, reported_player_id: opponentId, reason, details
        }).select("id,status,created_at").single();
        if (error) {
          if (error.code === "23505") return json({ error: "Bu maç için zaten bildirim gönderdin." }, 409);
          return json({ error: "Bildirim kaydedilemedi." }, 500);
        }
        await recordAntiCheatEvent(userId, gameId, "player_report", 0, { report_id: report.id });
        return json({ submitted: true, report });
      }

      const restrictedActions = ["join_queue","join_private_room","create_private_room","submit_move","tournament_join","tournament_checkin","tournament_start_round"];
      if (restrictedActions.includes(String(action))) {
        const sanction = await activeAntiCheatSanction(userId);
        if (sanction && (sanction.sanction_type === "permanent_ban" || sanction.sanction_type === "temporary_account_lock" || sanction.sanction_type === "temporary_match_lock")) {
          return json({ error: "Fair Play kısıtlaması nedeniyle çevrimiçi maç işlemi şu anda kullanılamıyor.", sanction: { type: sanction.sanction_type, ends_at: sanction.ends_at, reason: sanction.reason } }, 403);
        }
      }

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
        const tournamentViewer = await isTournamentParticipant(gameId, userId);
        const { data: tournamentMatch } = await admin.from("tournament_matches")
          .select("tournament_id").eq("game_id", gameId).maybeSingle();
        const { data: publicTournament } = tournamentMatch?.tournament_id
          ? await admin.from("tournaments").select("id").eq("id", tournamentMatch.tournament_id).in("status", ["active","completed"]).maybeSingle()
          : { data: null };
        const publicTournamentGame = !!publicTournament;
        if ((friendshipError || !friendship) && !tournamentViewer && !publicTournamentGame) return json({ error: "Bu maç yalnızca kabul edilmiş arkadaşlar ve herkese açık turnuva izleyicileri tarafından izlenebilir." }, 403);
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
        // Anonymous Guest sessions must never enter rated matchmaking, even if a client tampers with the request.
        const rated = isAnonymousUser ? false : body.rated !== false;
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

      if (action === "heartbeat_queue") {
        const { data, error } = await admin.rpc("veyra_heartbeat_matchmaking", {
          p_user_id: userId,
        });
        if (error) return json({ error: "Could not renew matchmaking presence." }, 400);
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

      if (action === "clock_sync") {
        return json({ server_now_ms: Date.now(), server_time: new Date().toISOString() });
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
        if (!/^[0-9a-f-]{36}$/i.test(gameId)) return json({ error: "Invalid game id." }, 400);
        if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
          await recordAntiCheatEvent(userId, gameId, "malformed_move_request", 2, { payload_shape: "invalid_uci" });
          return json({ error: "Invalid move format." }, 400);
        }
        const { data: rate, error: rateError } = await admin.rpc("veyra_anticheat_consume_move_request", {
          p_user_id: userId, p_game_id: gameId
        });
        if (rateError) return json({ error: "Fair Play koruması şu anda doğrulanamıyor; lütfen tekrar dene." }, 503);
        if (rate?.allowed === false) {
          await recordAntiCheatEvent(userId, gameId, "move_request_flood", 40, { request_count: rate.request_count, blocked_until: rate.blocked_until });
          return json({ error: "Çok sık hamle isteği gönderildi. 30 saniye sonra tekrar dene.", blocked_until: rate.blocked_until }, 429);
        }

        const { data: game, error: gameError } = await admin
          .from("games")
          .select("id,white_player_id,black_player_id,status,current_fen,pgn,time_control_seconds,increment_seconds,white_clock_ms,black_clock_ms,started_at,last_move_at")
          .eq("id", gameId)
          .maybeSingle();

        if (gameError || !game) return json({ error: "Game not found." }, 404);
        if (game.status !== "in_progress") return json({ error: "Game is not active." }, 409);

        const chess = new Chess();
        const { data: historyRows, error: historyError } = await admin.from("game_moves")
          .select("uci").eq("game_id", gameId).order("ply", { ascending: true });
        if (historyError) return json({ error: "Game history could not be loaded; move rejected." }, 503);
        try {
          for (const row of historyRows ?? []) {
            const recordedUci = String(row.uci ?? "");
            if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(recordedUci)) throw new Error("Invalid stored UCI");
            chess.move({
              from: recordedUci.slice(0, 2),
              to: recordedUci.slice(2, 4),
              ...(recordedUci[4] ? { promotion: recordedUci[4] } : {})
            });
          }
        } catch {
          return json({ error: "Stored move history is invalid; move rejected to protect the game record." }, 409);
        }
        if (chess.fen() !== game.current_fen) {
          return json({ error: "Stored move history and current position do not match; move rejected." }, 409);
        }
        const side = chess.turn();
        const isWhite = game.white_player_id === userId;
        const isBlack = game.black_player_id === userId;
        if (!isWhite && !isBlack) {
          await recordAntiCheatEvent(userId, gameId, "foreign_game_move", 15, { action: "submit_move" });
          return json({ error: "You are not a player in this game." }, 403);
        }
        if ((side === "w" && !isWhite) || (side === "b" && !isBlack)) {
          await recordAntiCheatEvent(userId, gameId, "turn_violation", 3, { side_to_move: side });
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
          await recordAntiCheatEvent(userId, gameId, "illegal_move", 1, { move: uci });
          return json({ error: "Illegal chess move." }, 400);
        }
        if (!move) {
          await recordAntiCheatEvent(userId, gameId, "illegal_move", 1, { move: uci });
          return json({ error: "Illegal chess move." }, 400);
        }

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



      if (action === "daily_puzzle_snapshot") {
        const puzzleDate = String(body.puzzle_date ?? "");
        if (!validatePuzzleDate(puzzleDate)) return json({ error: "Günlük bulmaca yalnızca bugünün takvim tarihi için açılabilir." }, 400);
        const { data: calendar, error: calendarError } = await admin.from("daily_puzzles").select("puzzle_id").eq("puzzle_date", puzzleDate).maybeSingle();
        if (calendarError || !calendar) return json({ error: "Bu tarihin günlük bulmacası bulunamadı." }, 404);
        const { data: puzzle, error: puzzleError } = await admin.from("daily_puzzle_bank")
          .select("id,puzzle_key,title,theme,difficulty,rating,fen").eq("id", calendar.puzzle_id).single();
        if (puzzleError || !puzzle) return json({ error: "Bulmaca yüklenemedi." }, 400);
        return json({ puzzle, stats: await dailyPuzzleStats(userId, puzzleDate) });
      }
      if (action === "daily_puzzle_solve") {
        const puzzleDate = String(body.puzzle_date ?? "");
        const puzzleId = Number(body.puzzle_id);
        const uci = String(body.uci ?? "").toLowerCase();
        if (!validatePuzzleDate(puzzleDate) || !Number.isInteger(puzzleId) || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) {
          return json({ error: "Günlük bulmaca yanıtı geçersiz." }, 400);
        }
        const { data: calendar } = await admin.from("daily_puzzles").select("puzzle_id").eq("puzzle_date", puzzleDate).maybeSingle();
        if (!calendar || calendar.puzzle_id !== puzzleId) return json({ error: "Bu bulmaca bugünün takvim kaydıyla eşleşmiyor." }, 409);
        const { data: puzzle, error: puzzleError } = await admin.from("daily_puzzle_bank").select("fen,solution_uci").eq("id", puzzleId).single();
        if (puzzleError || !puzzle || puzzle.solution_uci !== uci) return json({ error: "Hamle çözümle eşleşmiyor." }, 409);
        const validationGame = new Chess(puzzle.fen);
        try {
          const move = validationGame.move({ from: uci.slice(0,2), to: uci.slice(2,4), ...(uci.length===5?{promotion:uci[4]}:{}) });
          if (!move || (move.from+move.to+(move.promotion??"")) !== puzzle.solution_uci || !validationGame.isCheckmate()) {
            return json({ error: "Bulmaca hamlesi doğrulanamadı." }, 409);
          }
        } catch {
          return json({ error: "Bulmaca hamlesi yasal değil." }, 409);
        }
        const { error: saveError } = await admin.from("daily_puzzle_completions")
          .upsert({ user_id: userId, puzzle_date: puzzleDate, puzzle_id: puzzleId }, { onConflict: "user_id,puzzle_date", ignoreDuplicates: true });
        if (saveError) return json({ error: "Günlük çözüm kaydedilemedi." }, 400);
        return json({ solved: true, stats: await dailyPuzzleStats(userId, puzzleDate) });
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

      if (action === "tournament_withdraw") {
        const tournamentId = String(body.tournament_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(tournamentId)) return json({ error: "Geçersiz turnuva kimliği." }, 400);
        const { data, error } = await admin.rpc("veyra_withdraw_from_tournament", {
          p_tournament_id: tournamentId,
          p_user_id: userId
        });
        if (error) return json({ error: error.message || "Turnuvadan çekilme kaydedilemedi." }, 409);
        return json(data ?? { withdrawn: true });
      }

      if (action === "tournament_public_snapshot") {
        const tournamentId = String(body.tournament_id ?? "");
        const { data: tournaments, error: listError } = await admin.from("tournaments")
          .select("id,name,description,host_id,status,time_control_seconds,increment_seconds,max_players,rounds_total,current_round,check_in_round,check_in_opened_at,check_in_closes_at,created_at")
          .in("status", ["registration","active","completed"])
          .order("created_at", { ascending: false }).limit(40);
        if (listError) return json({ error: "Turnuva listesi yüklenemedi." }, 400);
        const base = { tournaments: tournaments ?? [], season_key: "", season_standings: [], hall_of_fame: [] };
        if (!tournamentId) return json(base);
        if (!/^[0-9a-f-]{36}$/i.test(tournamentId)) return json({ error: "Geçersiz turnuva kimliği." }, 400);
        const { data: tournament, error: tournamentError } = await admin.from("tournaments")
          .select("id,name,description,host_id,status,time_control_seconds,increment_seconds,max_players,rounds_total,current_round,check_in_round,check_in_opened_at,check_in_closes_at,created_at")
          .eq("id", tournamentId).maybeSingle();
        if (tournamentError || !tournament) return json({ error: "Turnuva bulunamadı." }, 404);
        const [{ data: players, error: playersError }, { data: matches, error: matchesError }] = await Promise.all([
          admin.from("tournament_players")
            .select("tournament_id,user_id,score,buchholz,rating_snapshot,wins,draws,losses,byes,sonneborn_berger,progressive_score,color_balance,checked_in_round,checked_in_at,withdrawn_at,withdrawal_reason")
            .eq("tournament_id", tournamentId)
            .order("score", { ascending: false }).order("buchholz", { ascending: false })
            .order("sonneborn_berger", { ascending: false }).order("progressive_score", { ascending: false }),
          admin.from("tournament_matches")
            .select("id,round_number,white_player_id,black_player_id,game_id,result")
            .eq("tournament_id", tournamentId).order("round_number", { ascending: true })
        ]);
        if (playersError || matchesError) return json({ error: "Turnuva ayrıntıları yüklenemedi." }, 400);
        const gameIds = (matches ?? []).map((match: { game_id: string | null }) => match.game_id).filter(Boolean);
        const { data: games } = gameIds.length
          ? await admin.from("games").select("id,status,result").in("id", gameIds)
          : { data: [] };
        const gameMap = new Map((games ?? []).map((game: { id: string; status: string; result: string | null }) => [game.id, game]));
        const playerIds = [...new Set([tournament.host_id, ...(players ?? []).map((player: { user_id: string }) => player.user_id)])];
        const { data: profiles } = await admin.from("profiles")
          .select("id,username,display_name,avatar_url").in("id", playerIds);
        const publicMatches = (matches ?? []).map((match: { id: string; game_id: string | null }) => {
          const game = match.game_id ? gameMap.get(match.game_id) : null;
          return { ...match, game_status: game?.status ?? null, game_result: game?.result ?? null, adjudication: null };
        });
        return json({
          ...base, tournament,
          players: players ?? [], profiles: profiles ?? [],
          matches: publicMatches, tournament_results: []
        });
      }

      if (action === "tournament_snapshot") {
        const tournamentId = String(body.tournament_id ?? "");
        const now = new Date().toISOString();
        const liveStandingStats = new Map<string, Record<string, number>>();
        if (tournamentId) {
          const { data: tournamentForScores } = await admin.from("tournaments").select("current_round,rounds_total,status")
            .eq("id", tournamentId).maybeSingle();
          if (tournamentForScores?.status === "active" && tournamentForScores.current_round > 0) {
            const { data: allMatches } = await admin.from("tournament_matches")
              .select("round_number,white_player_id,black_player_id,result,game_id").eq("tournament_id", tournamentId).order("round_number");
            const gameIds = (allMatches ?? []).map((m: {game_id:string|null}) => m.game_id).filter(Boolean);
            const { data: allGames } = gameIds.length
              ? await admin.from("games").select("id,result,status").in("id", gameIds)
              : { data: [] };
            const gameMap = new Map((allGames ?? []).map((g: {id:string;result:string|null;status:string}) => [g.id,g]));
            type StandingStats = {score:number;wins:number;draws:number;losses:number;opponents:Array<{id:string;points:number}>;byes:number;colorBalance:number;progressiveScore:number};
            const stats = new Map<string,StandingStats>();
            const ensureStats = (id:string) => {
              if (!stats.has(id)) stats.set(id,{score:0,wins:0,draws:0,losses:0,opponents:[],byes:0,colorBalance:0,progressiveScore:0});
              return stats.get(id)!;
            };
            let activeRound = -1;
            const addProgressiveRound = () => { for (const value of stats.values()) value.progressiveScore += value.score; };
            for (const m of allMatches ?? []) {
              if (activeRound !== -1 && m.round_number !== activeRound) addProgressiveRound();
              activeRound = m.round_number;
              if (!m.white_player_id) continue;
              const white=ensureStats(m.white_player_id);
              if (m.result==="bye") { white.score+=1;white.wins++;white.byes++;continue; }
              if (!m.black_player_id || !m.game_id) continue;
              const game=gameMap.get(m.game_id);
              if (!game || game.status!=="completed" || !game.result) continue;
              const black=ensureStats(m.black_player_id);
              white.colorBalance++;black.colorBalance--;
              if(game.result==="1-0"){
                white.score++;white.wins++;black.losses++;
                white.opponents.push({id:m.black_player_id,points:1});
                black.opponents.push({id:m.white_player_id,points:0});
              } else if(game.result==="0-1"){
                black.score++;black.wins++;white.losses++;
                white.opponents.push({id:m.black_player_id,points:0});
                black.opponents.push({id:m.white_player_id,points:1});
              } else {
                white.score+=0.5;black.score+=0.5;white.draws++;black.draws++;
                white.opponents.push({id:m.black_player_id,points:0.5});
                black.opponents.push({id:m.white_player_id,points:0.5});
              }
            }
            if(activeRound!==-1)addProgressiveRound();
            const { data: registered } = await admin.from("tournament_players")
              .select("user_id,rating_snapshot,joined_at").eq("tournament_id",tournamentId);
            const finalStatsRows: Array<Record<string, unknown>> = [];
            for (const p of registered ?? []) {
              const stat=ensureStats(p.user_id);
              const buchholz=stat.opponents.reduce((sum,op)=>sum+(stats.get(op.id)?.score??0),0);
              const sonnebornBerger=stat.opponents.reduce((sum,op)=>sum+(stats.get(op.id)?.score??0)*op.points,0);
              const computed = {
                score:stat.score,wins:stat.wins,draws:stat.draws,losses:stat.losses,byes:stat.byes,
                buchholz,sonneborn_berger:sonnebornBerger,
                progressive_score:stat.progressiveScore,color_balance:stat.colorBalance
              };
              liveStandingStats.set(p.user_id,computed);
              finalStatsRows.push({
                tournament_id:tournamentId,user_id:p.user_id,rating_snapshot:p.rating_snapshot,
                joined_at:p.joined_at,...computed
              });
            }
            const gamesFinished=(allMatches??[]).filter((m: {result:string|null;game_id:string|null;white_player_id:string|null;black_player_id:string|null})=>{
              if(m.result==="bye") return !!m.white_player_id&&!m.black_player_id&&!m.game_id;
              if(!m.white_player_id||!m.black_player_id||m.white_player_id===m.black_player_id) return false;
              const game=m.game_id?gameMap.get(m.game_id):null;
              const validResult=game?.result==="1-0"||game?.result==="0-1"||game?.result==="1/2-1/2";
              return !!game&&game.status==="completed"&&validResult&&(!m.result||m.result===game.result);
            }).length;
            const hasTournamentMatches=(allMatches??[]).length>0;
            const roundPlayers=new Set<string>(), opponentPairs=new Set<string>(), byeRounds=new Set<number>();
            const validPairings=(allMatches??[]).every((m: {round_number:number;result:string|null;game_id:string|null;white_player_id:string|null;black_player_id:string|null})=>{
              const round=Number(m.round_number);
              if(!Number.isInteger(round)||round<1) return false;
              if(m.result==="bye") {
                if(!m.white_player_id||m.black_player_id||m.game_id||byeRounds.has(round)) return false;
                const key=round+":"+m.white_player_id;
                if(roundPlayers.has(key)) return false;
                roundPlayers.add(key);byeRounds.add(round);return true;
              }
              if(!m.white_player_id||!m.black_player_id||m.white_player_id===m.black_player_id) return false;
              const whiteKey=round+":"+m.white_player_id,blackKey=round+":"+m.black_player_id;
              if(roundPlayers.has(whiteKey)||roundPlayers.has(blackKey)) return false;
              roundPlayers.add(whiteKey);roundPlayers.add(blackKey);
              const pairKey=[m.white_player_id,m.black_player_id].sort().join(":");
              if(opponentPairs.has(pairKey)) return false;
              opponentPairs.add(pairKey);return true;
            });
            if(tournamentForScores.current_round>=tournamentForScores.rounds_total && hasTournamentMatches && validPairings && gamesFinished===(allMatches??[]).length) {
              const {error: standingsError}=await admin.from("tournament_players")
                .upsert(finalStatsRows,{onConflict:"tournament_id,user_id"});
              if(standingsError) return json({error:"Son turnuva puanları kaydedilemedi."},400);
              await admin.from("tournaments").update({status:"completed",finished_at:now}).eq("id",tournamentId).eq("status","active");
            }
          }
        }
        if (tournamentId) {
          const { data: finishedTournament } = await admin.from("tournaments").select("status,finished_at")
            .eq("id",tournamentId).maybeSingle();
          if (finishedTournament?.status === "completed") {
            const { data: finalPlayers } = await admin.from("tournament_players").select("user_id,score,buchholz,sonneborn_berger,progressive_score,color_balance,rating_snapshot,joined_at")
              .eq("tournament_id",tournamentId).order("score",{ascending:false}).order("buchholz",{ascending:false}).order("sonneborn_berger",{ascending:false}).order("progressive_score",{ascending:false}).order("rating_snapshot",{ascending:false,nullsFirst:false}).order("joined_at",{ascending:true});
            const completedAt=finishedTournament.finished_at??now;
            const date=new Date(completedAt);
            const seasonKey=date.getUTCFullYear()+"-Q"+(Math.floor(date.getUTCMonth()/3)+1);
            const results=(finalPlayers??[]).map((p: {user_id:string;score:number;buchholz:number;sonneborn_berger:number;progressive_score:number;color_balance:number;rating_snapshot:number;joined_at:string},index:number)=>({
              tournament_id:tournamentId,user_id:p.user_id,season_key:seasonKey,placement:index+1,
              score:p.score,buchholz:p.buchholz,sonneborn_berger:p.sonneborn_berger,progressive_score:p.progressive_score,color_balance:p.color_balance,award_points:index===0?30:index===1?18:index===2?12:3,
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
        const matchIds=(matches??[]).map((m: {id:string})=>m.id);
        const {data: adjudications}=matchIds.length
          ?await admin.from("tournament_match_adjudications").select("match_id,host_id,result,reason_code,created_at").in("match_id",matchIds)
          :{data:[]};
        const adjudicationMap=new Map((adjudications??[]).map((a: {match_id:string;[key:string]:unknown})=>[a.match_id,a]));
        const enrichedMatches=(matches??[]).map((m: {id:string;game_id:string|null;[key:string]:unknown})=>({
          ...m,game_status:m.game_id?matchGameMap.get(m.game_id)?.status??null:null,
          game_result:m.game_id?matchGameMap.get(m.game_id)?.result??null:null,
          adjudication:adjudicationMap.get(m.id)??null
        }));
        const {data: tournamentResults}=await admin.from("tournament_results").select("placement,score,buchholz,award_points,trophy,completed_at,season_key").eq("tournament_id",tournamentId).order("placement");
        const enrichedPlayers=(players??[]).map((p: {user_id:string;[key:string]:unknown})=>({...p,...liveStandingStats.get(p.user_id)}))
          .sort((a,b)=>Number(b.score)-Number(a.score)||Number(b.buchholz)-Number(a.buchholz)||
            Number(b.sonneborn_berger)-Number(a.sonneborn_berger)||Number(b.progressive_score)-Number(a.progressive_score)||
            Number(b.rating_snapshot)-Number(a.rating_snapshot)||String(a.joined_at??'').localeCompare(String(b.joined_at??'')));
        return json({ tournaments: tournaments ?? [], tournament, players: enrichedPlayers, profiles: profiles ?? [], matches: enrichedMatches, tournament_results:tournamentResults??[], season_key:currentSeason, season_standings:seasonStandings, hall_of_fame:hallOfFame, user_id: userId });
      }

      if (action === "tournament_open_checkin") {
        const tournamentId = String(body.tournament_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(tournamentId)) return json({ error: "Geçersiz turnuva kimliği." }, 400);
        const { data, error } = await admin.rpc("veyra_open_tournament_checkin", {
          p_tournament_id: tournamentId, p_host_id: userId
        });
        if (error) return json({ error: error.message || "Check-in açılamadı." }, 409);
        return json(data ?? { opened: true });
      }

      if (action === "tournament_checkin") {
        const tournamentId = String(body.tournament_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(tournamentId)) return json({ error: "Geçersiz turnuva kimliği." }, 400);
        const { data, error } = await admin.rpc("veyra_checkin_tournament", {
          p_tournament_id: tournamentId, p_user_id: userId
        });
        if (error) return json({ error: error.message || "Check-in kaydedilemedi." }, 409);
        return json(data ?? { checked_in: true });
      }

      if (action === "tournament_start_round") {
        const tournamentId = String(body.tournament_id ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(tournamentId)) return json({ error: "Geçersiz turnuva kimliği." }, 400);
        const { data, error } = await admin.rpc("veyra_finalize_and_start_tournament_round", {
          p_tournament_id: tournamentId, p_host_id: userId
        });
        if (error) return json({ error: error.message || "Check-in ve tur eşleşmeleri güvenli şekilde tamamlanamadı." }, 409);
        return json(data ?? { started: true });
      }

      if (action === "tournament_adjudicate_match") {
        const matchId = String(body.match_id ?? "");
        const result = String(body.result ?? "");
        const reasonCode = String(body.reason_code ?? "");
        if (!/^[0-9a-f-]{36}$/i.test(matchId) || !["1-0","0-1","1/2-1/2"].includes(result) ||
            !["opponent_no_show","connection_lost","technical_issue","other"].includes(reasonCode)) {
          return json({ error: "Geçersiz maç, sonuç veya karar nedeni." }, 400);
        }
        const { data, error } = await admin.rpc("veyra_adjudicate_tournament_match", {
          p_match_id: matchId,
          p_host_id: userId,
          p_result: result,
          p_reason_code: reasonCode
        });
        if (error) return json({ error: error.message || "Organizatör kararı kaydedilemedi." }, 409);
        return json(data ?? { adjudicated: true });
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
