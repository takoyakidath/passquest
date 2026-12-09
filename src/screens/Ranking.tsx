import { useEffect, useState } from 'react'
import { fetchRanking, type Account, type Ranking, type RankingKind } from '../api'
import { Icon, TopBar } from '../ui'

const KINDS: { value: RankingKind; label: string; unit: string }[] = [
  { value: 'week', label: '今週の正解数', unit: '問' },
  { value: 'total', label: '累計の経験値', unit: 'XP' },
]

export function RankingScreen(props: {
  account: Account | null
  available: boolean
  /** 表示の前に自分の記録を送っておく */
  refresh: () => Promise<void>
  onJoin: () => void
  onSettings: () => void
  onBack: () => void
}) {
  const [kind, setKind] = useState<RankingKind>('week')
  const [data, setData] = useState<Ranking | null>(null)
  const [error, setError] = useState<string | null>(null)
  const unit = KINDS.find((k) => k.value === kind)!.unit
  const ranked = props.account?.ranked ?? false
  const { refresh } = props

  useEffect(() => {
    let alive = true
    const load = async () => {
      await refresh().catch(() => {})
      try {
        const r = await fetchRanking(kind)
        if (alive) {
          setData(r)
          setError(null)
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : '読み込めませんでした')
      }
    }
    void load()
    return () => {
      alive = false
    }
  }, [kind, ranked, refresh])

  return (
    <main className="page">
      <TopBar title="ランキング" onBack={props.onBack} />

      <div className="level-picker two" role="tablist" aria-label="ランキングの種類">
        {KINDS.map((k) => (
          <button
            key={k.value}
            type="button"
            role="tab"
            aria-selected={kind === k.value}
            className={kind === k.value ? 'on' : ''}
            onClick={() => {
              setKind(k.value)
              setData(null)
            }}
          >
            {k.label}
          </button>
        ))}
      </div>

      {!props.account ? (
        <div className="nl-alert advice">
          <Icon name="info" fill />
          <p>
            ランキングに参加するには、設定から Google でログインしてください。
            <button className="link" onClick={props.onSettings}>
              設定を開く
            </button>
          </p>
        </div>
      ) : !ranked ? (
        <div className="nl-alert advice">
          <Icon name="info" fill />
          <p>
            まだランキングに参加していません。参加すると「{props.account.nickname}」の名前で表示されます（名前は設定で変えられます）。
            <button className="link" onClick={props.onJoin}>
              参加する
            </button>
          </p>
        </div>
      ) : (
        data?.me && (
          <p className="ranking-me">
            あなた（{props.account.nickname}）：{data.me.rank ? `${data.me.rank}位` : '圏外'} ・ {data.me.value}
            {unit}
          </p>
        )
      )}

      {error && (
        <div className="nl-alert nl-alert-danger" role="alert">
          <Icon name="error" fill />
          <p>{error}</p>
        </div>
      )}

      {!data && !error && <p className="muted small">読み込み中…</p>}
      {data && data.rows.length === 0 && (
        <div className="empty-message">
          <Icon name="leaderboard" className="empty-icon" />
          <p className="empty-title">まだ誰もいません</p>
          <p className="empty-text">問題を解いて、最初の1人になりましょう。</p>
        </div>
      )}
      {data && data.rows.length > 0 && (
        <table className="nl-table ranking-table">
          <thead>
            <tr>
              <th scope="col">順位</th>
              <th scope="col">名前</th>
              <th scope="col" className="num">
                {KINDS.find((k) => k.value === kind)!.label}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r, i) => (
              <tr key={`${r.nickname}-${i}`} className={ranked && props.account?.nickname === r.nickname ? 'me' : ''}>
                <td className="num">{i + 1}</td>
                <td>{r.nickname}</td>
                <td className="num">
                  {r.value.toLocaleString()}
                  <small> {unit}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="small muted">今週の正解数は、直近7日間に正解した問題の数です。最後に同期した時点の記録で数えます。</p>
    </main>
  )
}
