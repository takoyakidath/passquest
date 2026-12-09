import { useCallback, useEffect, useMemo, useState } from 'react'
import { BY_ID, QUESTIONS, shuffle } from './data'
import {
  ACHIEVEMENTS,
  clearGame,
  earnedIds,
  levelInfo,
  loadGame,
  quizXp,
  saveGame,
  touchDay,
  type GameState,
} from './game'
import {
  clearAll,
  loadHistory,
  loadSession,
  recordAnswer,
  saveHistory,
  saveSession,
  wrongIds,
  type History,
  type Session,
} from './storage'
import { Achievements, ExamList, FieldList, Home } from './screens/Menus'
import { answeredCount, isFinished, Quiz, Result } from './screens/Quiz'
import { CopyGame, RecallGame } from './screens/Typing'
import { Toasts } from './ui'

type Screen = 'home' | 'exams' | 'fields' | 'quiz' | 'result' | 'recall' | 'copy' | 'achievements'

export default function App() {
  const [history, setHistory] = useState<History>(loadHistory)
  const [game, setGame] = useState<GameState>(loadGame)
  const [session, setSession] = useState<Session | null>(() => {
    const s = loadSession()
    // データ更新などで存在しない問題が混ざっていたら破棄
    return s && s.ids.every((id) => BY_ID.has(id)) ? s : null
  })
  const [screen, setScreen] = useState<Screen>('home')
  const [toasts, setToasts] = useState<string[]>([])
  const clearToasts = useCallback(() => setToasts([]), [])

  useEffect(() => {
    saveHistory(history)
  }, [history])
  useEffect(() => {
    saveSession(session)
  }, [session])
  useEffect(() => {
    saveGame(game)
  }, [game])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])

  // 新しく条件を満たした実績を解除して通知する
  useEffect(() => {
    const fresh = earnedIds({ history, game }).filter((id) => !game.unlocked.includes(id))
    if (fresh.length === 0) return
    setGame((g) => ({ ...g, unlocked: [...g.unlocked, ...fresh] }))
    setToasts((t) => [...t, ...fresh.map((id) => `実績解除：${ACHIEVEMENTS.find((a) => a.id === id)?.title}`)])
  }, [history, game])

  const reviewIds = useMemo(() => wrongIds(history).filter((id) => BY_ID.has(id)), [history])

  /** 経験値を加え、今日解いたことを記録する */
  const gainXp = useCallback((amount: number, patch: (g: GameState) => GameState = (g) => g) => {
    setGame((g) => patch(touchDay({ ...g, xp: g.xp + amount })))
  }, [])

  // レベルが上がったら通知
  const level = levelInfo(game.xp).level
  const [shownLevel, setShownLevel] = useState(level)
  if (level !== shownLevel) {
    setShownLevel(level)
    if (level > shownLevel) setToasts((t) => [...t, `レベル ${level} にアップ！`])
  }

  const start = (title: string, ids: string[]) => {
    if (ids.length === 0) return
    if (session && !isFinished(session) && answeredCount(session) > 0) {
      const ok = window.confirm(
        `解きかけの「${session.title}」（${answeredCount(session)}/${session.ids.length}問）があります。破棄して新しく始めますか？`,
      )
      if (!ok) return
    }
    setSession({
      title,
      ids,
      answers: ids.map(() => null),
      gains: ids.map(() => 0),
      combo: 0,
      index: 0,
      startedAt: Date.now(),
    })
    setScreen('quiz')
  }

  const answer = (choice: number) => {
    if (!session || session.answers[session.index] !== null) return
    const q = BY_ID.get(session.ids[session.index])!
    const correct = choice === q.answer
    const combo = correct ? session.combo + 1 : 0
    const xp = quizXp(correct, combo)
    const answers = [...session.answers]
    answers[session.index] = choice
    const gains = [...session.gains]
    gains[session.index] = xp
    setSession({ ...session, answers, gains, combo })
    setHistory((h) => recordAnswer(h, q.id, correct))
    gainXp(xp, (g) => ({ ...g, maxCombo: Math.max(g.maxCombo, combo) }))
  }

  const next = () => {
    if (!session) return
    if (session.index + 1 >= session.ids.length) {
      setScreen('result')
    } else {
      setSession({ ...session, index: session.index + 1 })
      window.scrollTo(0, 0)
    }
  }

  const reset = () => {
    if (!window.confirm('回答履歴・経験値・実績をすべて消去します。よろしいですか？')) return
    clearAll()
    clearGame()
    setHistory({})
    setSession(null)
    setGame(loadGame())
  }

  const home = () => setScreen('home')

  const page = (() => {
    switch (screen) {
      case 'quiz':
        if (session) return <Quiz session={session} onAnswer={answer} onNext={next} onQuit={home} />
        break
      case 'result':
        if (session)
          return (
            <Result session={session} onRetry={(ids) => start(`${session.title}・解き直し`, ids)} onHome={home} />
          )
        break
      case 'exams':
        return (
          <ExamList
            history={history}
            onBack={home}
            onPick={(exam) =>
              start(
                `${exam}（通し）`,
                QUESTIONS.filter((q) => q.exam === exam)
                  .sort((a, b) => a.no - b.no)
                  .map((q) => q.id),
              )
            }
          />
        )
      case 'fields':
        return (
          <FieldList
            history={history}
            onBack={home}
            onPick={(field, count) => {
              const ids = shuffle(QUESTIONS.filter((q) => q.field === field).map((q) => q.id))
              start(`${field}（${count ?? ids.length}問）`, count ? ids.slice(0, count) : ids)
            }}
          />
        )
      case 'achievements':
        return <Achievements game={game} onBack={home} />
      case 'recall':
        return (
          <RecallGame
            best={game.best.recall}
            onRecord={(id, correct, xp) => {
              setHistory((h) => recordAnswer(h, id, correct))
              gainXp(xp)
            }}
            onFinish={(score) =>
              setGame((g) => ({ ...g, best: { ...g.best, recall: Math.max(g.best.recall, score) } }))
            }
            onQuit={home}
          />
        )
      case 'copy':
        return (
          <CopyGame
            best={game.best.copy}
            onFinish={(score) =>
              gainXp(Math.floor(score / 5), (g) => ({ ...g, best: { ...g.best, copy: Math.max(g.best.copy, score) } }))
            }
            onQuit={home}
          />
        )
    }
    return (
      <Home
        history={history}
        game={game}
        session={session}
        reviewCount={reviewIds.length}
        onResume={() => setScreen(session && isFinished(session) ? 'result' : 'quiz')}
        onExams={() => setScreen('exams')}
        onFields={() => setScreen('fields')}
        onRandom={() => start('ランダム10問', shuffle(QUESTIONS.map((q) => q.id)).slice(0, 10))}
        onReview={() => start(`間違い復習（${reviewIds.length}問）`, shuffle(reviewIds))}
        onRecall={() => setScreen('recall')}
        onCopy={() => setScreen('copy')}
        onAchievements={() => setScreen('achievements')}
        onReset={reset}
      />
    )
  })()

  return (
    <>
      {page}
      <Toasts items={toasts} onDone={clearToasts} />
    </>
  )
}
