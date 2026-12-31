export const RIVAL_STAGES = [
  { id: 'efe-250', name: 'Efe', rating: 250, tier: 'Çaylak Ligi', avatar: '♟', motto: 'İlk basamak. Temelini sağlam kur.' },
  { id: 'mert-550', name: 'Mert', rating: 550, tier: 'Kulüp Ligi', avatar: '♞', motto: 'Merkez mücadelesinde dikkatli ol.' },
  { id: 'deniz-950', name: 'Deniz', rating: 950, tier: 'Gelişim Ligi', avatar: '♜', motto: 'Dengeli oyun ve taş güvenliği.' },
  { id: 'baran-1250', name: 'Baran', rating: 1250, tier: 'Usta Adayları', avatar: '♝', motto: 'Taktik fırsatlarını kaçırma.' },
  { id: 'emir-1450', name: 'Emir', rating: 1450, tier: 'Usta Ligi', avatar: '♛', motto: 'Konumsal kararların sınanacak.' },
  { id: 'nova-1650', name: 'Nova', rating: 1650, tier: 'Şampiyonlar Ligi', avatar: '✦', motto: 'Zirve maçı. Her tempo önemli.' },
];

export function getRivalLeagueState(archive = []) {
  const eligible = archive.filter(game =>
    game?.rivalLeague === true &&
    game?.mode === 'computer' &&
    typeof game.botId === 'string' &&
    game.assisted !== true &&
    ['win', 'loss', 'draw'].includes(game.outcome)
  );
  const records = RIVAL_STAGES.map(stage => {
    const matches = eligible.filter(game => game.botId === stage.id);
    return {
      ...stage,
      wins: matches.filter(game => game.outcome === 'win').length,
      losses: matches.filter(game => game.outcome === 'loss').length,
      draws: matches.filter(game => game.outcome === 'draw').length,
      played: matches.length,
      cleared: matches.some(game => game.outcome === 'win'),
    };
  });
  const nextStage = records.findIndex(stage => !stage.cleared);
  const clearedCount = records.filter(stage => stage.cleared).length;
  return {
    records,
    clearedCount,
    totalStages: records.length,
    nextStage: nextStage < 0 ? null : nextStage,
    complete: clearedCount === records.length,
    eligibleMatches: eligible.length,
    points: records.reduce((sum, stage) => sum + stage.wins * 3 + stage.draws, 0),
  };
}
