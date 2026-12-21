import './game-end.css';

type ResultKind='win'|'loss'|'draw';

type Props={
  kind:ResultKind;
  title:string;
  description:string;
  animated:boolean;
  onDismiss:()=>void;
  onNewGame:()=>void;
  onReview:()=>void;
};

export default function GameEndOverlay({kind,title,description,animated,onDismiss,onNewGame,onReview}:Props){
  const particles=Array.from({length:22},(_,index)=>index);
  return <div className={'veyra-result-backdrop'+(animated?' is-animated':'')} role="presentation">
    <section className={'veyra-result-card result-'+kind} role="dialog" aria-modal="true" aria-labelledby="veyra-result-title" aria-describedby="veyra-result-description">
      {animated&&<div className="veyra-result-particles" aria-hidden="true">{particles.map(index=><span key={index} style={{left:(index*37)%100+'%',animationDelay:(index%8)*.12+'s'}}/>)}</div>}
      <div className="veyra-result-emblem" aria-hidden="true">{kind==='win'?'♛':kind==='loss'?'♞':'½'}</div>
      <p className="veyra-result-kicker">VEYRA CHESS · MAÇ SONU</p>
      <h2 id="veyra-result-title">{title}</h2>
      <p id="veyra-result-description">{description}</p>
      <div className="veyra-result-actions">
        <button type="button" className="veyra-result-primary" onClick={onNewGame}>Yeni oyun</button>
        <button type="button" className="veyra-result-secondary" onClick={onReview}>Oyunu analiz et</button>
        <button type="button" className="veyra-result-quiet" onClick={onDismiss}>Tahtaya dön</button>
      </div>
    </section>
  </div>;
}
