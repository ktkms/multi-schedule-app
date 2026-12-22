import type { Participant } from './event-details-section';

/** 集計から除外した参加者を取り消し線で示し、名前のボタンで表示を切り替える。 */
export default function ParticipantToggle({
  participants,
  myParticipantId,
  isExcluded,
  onToggle,
}: {
  participants: Participant[];
  myParticipantId?: string | null;
  isExcluded: (id: string) => boolean;
  onToggle: (id: string) => void;
}) {
  return (
    <>
      <span className="text-base-content/70 mr-2 text-sm font-medium">表示選択:</span>
      {participants.map((p) => (
        <button
          key={p.id}
          type="button"
          className={`participant-toggle btn btn-sm min-h-9 cursor-pointer rounded-lg bg-transparent px-3 py-2 font-medium shadow-none transition-colors ${
            isExcluded(p.id)
              ? 'border-base-300 text-base-content/45 line-through'
              : 'border-primary/30 text-base-content'
          }`}
          aria-pressed={isExcluded(p.id)}
          onClick={() => onToggle(p.id)}
          title={isExcluded(p.id) ? '表示に戻す' : '非表示にする'}
        >
          {p.name}
          {myParticipantId === p.id && <span className="text-success ml-1 text-xs">（自分）</span>}
        </button>
      ))}
    </>
  );
}
