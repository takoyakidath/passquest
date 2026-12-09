import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { BY_ID, QUESTIONS, shuffle } from './data'
import {
  ACHIEVEMENTS,
  earnedIds,
  levelInfo,
  loadGame,
  quizXp,
  recordDay,
  saveGame,
  touchDay,
  type GameState,
} from './game'
import { composeMock, loadMock, saveMock, scoreMock, type MockSession } from './mock'
import {
  clearAll,
  dueIds,
  loadBookmarks,
  loadHistory,
  loadSession,
  loadSettings,
  recordAnswer,
  saveBookmarks,
  saveHistory,
  saveSession,
  saveSettings,
  wrongIds,
  type History,
  type Session,
  type Settings,
} from './storage'
import { Achievements, ExamList, FieldList, Home, Search } from './screens/Menus'
import { MockExam, MockIntro, MockResult } from './screens/Mock'
import { answeredCount, isFinished, Quiz, Result } from './screens/Quiz'
import { SettingsScreen } from './screens/Settings'
import { Stats } from './screens/Stats'
import { RankingScreen } from './screens/Ranking'
import { CopyGame, RecallGame } from './screens/Typing'
import { Toasts } from './ui'
import {
  apiAvailable,
  deleteAccount,
  fetchSync,
  flushAnswers,
  getToken,
  isConflict,
  loadAccount,
  loadQuestionStats,
  login,
  logout,
  pushSync,
  queueAnswer,
  updateAccount,
  type Account,
  type QuestionStats,
} from './api'
import { forgetSync, lastSyncedAt, loadBase, markSynced, mergeSync } from './sync'

export type SyncStatus = {
  available: boolean
  account: Account | null
  busy: boolean
  error: string | null
  lastAt: number | null
}

type Screen =
  | 'home'
  | 'exams'
  | 'fields'
  | 'quiz'
  | 'result'
  | 'recall'
  | 'copy'
  | 'achievements'
  | 'stats'
  | 'settings'
  | 'search'
  | 'mockIntro'
  | 'mock'
  | 'mockResult'
  | 'ranking'

/** 設定（テーマ・文字の大きさ）を <html> に反映する */
function applySettings(s: Settings) {
  const el = document.documentElement
  if (s.theme === 'auto') delete el.dataset.theme
  else el.dataset.theme = s.theme
  el.dataset.size = s.fontSize
}

const UPDATE_CHECK_MS = 60 * 60 * 1000 // 1時間

/**
 * 自動更新：新しい版を定期的（1時間ごと・アプリに戻ってきたとき）に確認し、
 * 見つかったらホーム画面にいるときに自動で切り替える。
 * 問題を解いている途中では切り替えない（再読み込みで入力中の状態が消えないように）。
 */
function useAutoUpdate(idle: boolean) {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return
      const check = () => {
        if (navigator.onLine) reg.update().catch(() => {})
      }
      setInterval(check, UPDATE_CHECK_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check()
      })
    },
  })
  useEffect(() => {
    if (needRefresh && idle) updateServiceWorker(true)
  }, [needRefresh, idle, updateServiceWorker])
}

export default function App() {
  const [history, setHistory] = useState<History>(loadHistory)
  const [game, setGame] = useState<GameState>(loadGame)
  const [bookmarks, setBookmarks] = useState<string[]>(loadBookmarks)
  const [settings, setSettings] = useState<Settings>(loadSettings)
  const [session, setSession] = useState<Session | null>(() => {
    const s = loadSession()
    // データ更新などで存在しない問題が混ざっていたら破棄
    return s && s.ids.every((id) => BY_ID.has(id)) ? s : null
  })
  const [mock, setMock] = useState<MockSession | null>(() => {
    const m = loadMock()
    return m && m.ids.every((id) => BY_ID.has(id)) ? m : null
  })
  const [screen, setScreen] = useState<Screen>('home')
  const [toasts, setToasts] = useState<string[]>([])
  const clearToasts = useCallback(() => setToasts([]), [])

  // アカウント（ロリポップの API）との同期
  const [sync, setSync] = useState<SyncStatus>(() => ({
    available: apiAvailable,
    account: apiAvailable ? loadAccount() : null,
    busy: false,
    error: null,
    lastAt: lastSyncedAt(),
  }))
  const latest = useRef({ history, game, bookmarks })
  useEffect(() => {
    latest.current = { history, game, bookmarks }
  }, [history, game, bookmarks])
  const syncing = useRef(false)
  const runSync = async (manual: boolean) => {
    flushAnswers().catch(() => {})
    if (syncing.current || !getToken() || !navigator.onLine) return
    syncing.current = true
    setSync((s) => ({ ...s, busy: true, error: null }))
    try {
      let remote = await fetchSync()
      // ほかの端末と同時に書き込んだときは、最新を取り直してマージし直す
      for (let attempt = 0; ; attempt++) {
        const local = latest.current
        const merged = remote.data ? mergeSync(local, remote.data, loadBase()) : local
        try {
          const version = await pushSync(merged, remote.version)
          markSynced(merged, version)
          setHistory(merged.history)
          setGame(merged.game)
          setBookmarks(merged.bookmarks)
          break
        } catch (e) {
          if (isConflict(e) && attempt < 3) {
            remote = e.body
            continue
          }
          throw e
        }
      }
      setSync((s) => ({ ...s, busy: false, lastAt: lastSyncedAt() }))
      if (manual) setToasts((t) => [...t, '記録を同期しました'])
    } catch (e) {
      const account = loadAccount()
      setSync((s) => ({
        ...s,
        account,
        busy: false,
        error: account ? (e instanceof Error ? e.message : '同期できませんでした') : 'ログインが切れました。もう一度ログインしてください',
      }))
    } finally {
      syncing.current = false
    }
  }
  const runSyncRef = useRef(runSync)
  useEffect(() => {
    runSyncRef.current = runSync
  })
  const refreshSync = useCallback(() => runSyncRef.current(false), [])
  const onLogin = useCallback(async (credential: string) => {
    setSync((s) => ({ ...s, busy: true, error: null }))
    try {
      const account = await login(credential)
      setSync((s) => ({ ...s, account, busy: false }))
      await runSyncRef.current(true)
    } catch (e) {
      setSync((s) => ({ ...s, busy: false, error: e instanceof Error ? e.message : 'ログインできませんでした' }))
    }
  }, [])
  const onLogout = async () => {
    await logout()
    forgetSync()
    setSync((s) => ({ ...s, account: null, error: null, lastAt: null }))
  }
  const onDeleteAccount = async () => {
    if (!confirm('アカウントと、サーバーに保存した記録を削除します。この端末の記録は残ります。よろしいですか？')) return
    try {
      await deleteAccount()
      forgetSync()
      setSync((s) => ({ ...s, account: null, error: null, lastAt: null }))
    } catch (e) {
      setSync((s) => ({ ...s, error: e instanceof Error ? e.message : '削除できませんでした' }))
    }
  }
  const onUpdateAccount = async (patch: Partial<Account>) => {
    try {
      const account = await updateAccount(patch)
      setSync((s) => ({ ...s, account, error: null }))
    } catch (e) {
      setSync((s) => ({ ...s, error: e instanceof Error ? e.message : '変更できませんでした' }))
    }
  }
  // 開いたとき・ホームに戻ったとき・アプリに戻ってきたとき（1分に1回まで）に自動で同期する
  const lastAuto = useRef(0)
  const autoSync = useCallback(() => {
    if (Date.now() - lastAuto.current < 60_000) return
    lastAuto.current = Date.now()
    void runSyncRef.current(false)
  }, [])
  useEffect(() => {
    autoSync()
    const onVisible = () => {
      if (document.visibilityState === 'visible') autoSync()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [autoSync])
  const prevScreen = useRef(screen)
  useEffect(() => {
    const prev = prevScreen.current
    prevScreen.current = screen
    if (screen === 'home' && prev !== 'home' && prev !== 'settings') {
      lastAuto.current = 0
      autoSync()
    }
  }, [screen, autoSync])

  // みんなの正答率
  const [questionStats, setQuestionStats] = useState<QuestionStats>({})
  useEffect(() => {
    loadQuestionStats().then(setQuestionStats, () => {})
  }, [])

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
    saveBookmarks(bookmarks)
  }, [bookmarks])
  useEffect(() => {
    saveMock(mock)
  }, [mock])
  useEffect(() => {
    saveSettings(settings)
    applySettings(settings)
  }, [settings])
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen])
  useEffect(() => {
    // ブラウザに記録を消さないよう頼む（許可されるかはブラウザ次第）
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  // 新しく条件を満たした実績を解除して通知する
  useEffect(() => {
    const fresh = earnedIds({ history, game }).filter((id) => !game.unlocked.includes(id))
    if (fresh.length === 0) return
    setGame((g) => ({ ...g, unlocked: [...g.unlocked, ...fresh] }))
    setToasts((t) => [...t, ...fresh.map((id) => `実績解除：${ACHIEVEMENTS.find((a) => a.id === id)?.title}`)])
  }, [history, game])

  // レベルが上がったら通知
  const level = levelInfo(game.xp).level
  const [shownLevel, setShownLevel] = useState(level)
  if (level !== shownLevel) {
    setShownLevel(level)
    if (level > shownLevel) setToasts((t) => [...t, `レベル ${level} にアップ！`])
  }

  // 今日の目標に届いたら通知
  const todayCount = game.lastDay ? (game.daily[game.lastDay]?.n ?? 0) : 0
  const [shownToday, setShownToday] = useState(todayCount)
  if (todayCount !== shownToday) {
    setShownToday(todayCount)
    const goal = settings.dailyGoal
    if (goal > 0 && shownToday < goal && todayCount >= goal) setToasts((t) => [...t, `今日の目標 ${goal}問を達成`])
  }

  const reviewIds = useMemo(() => wrongIds(history).filter((id) => BY_ID.has(id)), [history])
  const due = useMemo(() => dueIds(history).filter((id) => BY_ID.has(id)), [history])
  const unseen = useMemo(() => QUESTIONS.filter((q) => !history[q.id]).map((q) => q.id), [history])
  const validBookmarks = bookmarks.filter((id) => BY_ID.has(id))

  /** 経験値を加え、今日解いたことを記録する */
  const gainXp = useCallback((amount: number, patch: (g: GameState) => GameState = (g) => g) => {
    setGame((g) => patch(touchDay({ ...g, xp: g.xp + amount })))
  }, [])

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
    queueAnswer(q.id, correct)
    gainXp(xp, (g) => recordDay({ ...g, maxCombo: Math.max(g.maxCombo, combo) }, correct ? 1 : 0, 1))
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

  const toggleBookmark = (id: string) =>
    setBookmarks((b) => (b.includes(id) ? b.filter((x) => x !== id) : [...b, id]))

  const submitMock = useCallback(() => {
    const m = mock
    if (!m || m.finished) return
    const s = scoreMock(m)
    const now = Date.now()
    // 解答した問題だけを履歴に記録する（時間切れで見ていない問題は「未解答」のまま残す）
    setHistory((h) =>
      m.ids.reduce(
        (acc, id, i) => (m.answers[i] === null ? acc : recordAnswer(acc, id, m.answers[i] === BY_ID.get(id)!.answer, now)),
        h,
      ),
    )
    m.ids.forEach((id, i) => {
      if (m.answers[i] !== null) queueAnswer(id, m.answers[i] === BY_ID.get(id)!.answer)
    })
    const answered = m.answers.filter((a) => a !== null).length
    gainXp(s.correct * 10, (g) =>
      recordDay(
        { ...g, mocks: [...g.mocks, { at: now, correct: s.correct, total: s.total, score: s.score, pass: s.pass }] },
        s.correct,
        answered,
      ),
    )
    setMock({ ...m, finished: true })
    setScreen('mockResult')
  }, [mock, gainXp])

  const reset = () => {
    if (!window.confirm('回答履歴・経験値・実績・ブックマークをすべて消去します（設定は残ります）。よろしいですか？')) return
    clearAll()
    setHistory({})
    setSession(null)
    setMock(null)
    setBookmarks([])
    setGame(loadGame())
    setScreen('home')
  }

  const home = () => setScreen('home')
  useAutoUpdate(screen === 'home')

  const page = (() => {
    switch (screen) {
      case 'quiz':
        if (session) {
          const id = session.ids[session.index]
          return (
            <Quiz
              session={session}
              shuffleChoices={settings.shuffleChoices}
              bookmarked={bookmarks.includes(id)}
              onBookmark={() => toggleBookmark(id)}
              onAnswer={answer}
              onNext={next}
              onQuit={home}
              globalStat={questionStats[id]}
            />
          )
        }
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
      case 'ranking':
        return (
          <RankingScreen
            account={sync.account}
            available={sync.available}
            refresh={refreshSync}
            onJoin={() => onUpdateAccount({ ranked: true })}
            onSettings={() => setScreen('settings')}
            onBack={home}
          />
        )
      case 'stats':
        return <Stats history={history} game={game} onBack={home} />
      case 'settings':
        return (
          <SettingsScreen
            settings={settings}
            onChange={setSettings}
            onReset={reset}
            onBack={home}
            sync={sync}
            onLogin={onLogin}
            onSync={() => void runSync(true)}
            onLogout={onLogout}
            onDeleteAccount={onDeleteAccount}
            onUpdateAccount={onUpdateAccount}
          />
        )
      case 'search':
        return <Search history={history} bookmarks={validBookmarks} onBack={home} onStart={start} />
      case 'mockIntro':
        return (
          <MockIntro
            hasSaved={!!mock && !mock.finished}
            onBack={home}
            onResume={() => setScreen('mock')}
            onStart={() => {
              if (mock && !mock.finished && !window.confirm('受験中の模擬試験を破棄して、新しく始めますか？')) return
              setMock(composeMock())
              setScreen('mock')
            }}
          />
        )
      case 'mock':
        if (mock && !mock.finished) return <MockExam mock={mock} onChange={setMock} onSubmit={submitMock} onQuit={home} />
        break
      case 'mockResult':
        if (mock?.finished)
          return <MockResult mock={mock} onHome={home} onRetryWrong={(ids) => start('模擬試験の解き直し', shuffle(ids))} />
        break
      case 'recall':
        return (
          <RecallGame
            best={game.best.recall}
            onRecord={(id, correct, xp) => {
              setHistory((h) => recordAnswer(h, id, correct))
              gainXp(xp, (g) => recordDay(g, correct ? 1 : 0, 1))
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
        game={game}
        session={session}
        counts={{ review: reviewIds.length, due: due.length, unseen: unseen.length, bookmarks: validBookmarks.length }}
        hasMock={!!mock && !mock.finished}
        dailyGoal={settings.dailyGoal}
        sync={sync}
        onSync={() => void runSync(true)}
        onRanking={() => setScreen('ranking')}
        onResume={() => setScreen(session && isFinished(session) ? 'result' : 'quiz')}
        onExams={() => setScreen('exams')}
        onFields={() => setScreen('fields')}
        onRandom={() => start('ランダム10問', shuffle(QUESTIONS.map((q) => q.id)).slice(0, 10))}
        onUnseen={() => start('未解答から10問', shuffle(unseen).slice(0, 10))}
        onDue={() => start(`今日の復習（${due.length}問）`, due)}
        onReview={() => start(`間違い復習（${reviewIds.length}問）`, shuffle(reviewIds))}
        onBookmarks={() => start(`ブックマーク（${validBookmarks.length}問）`, shuffle(validBookmarks))}
        onMock={() => setScreen(mock && !mock.finished ? 'mock' : 'mockIntro')}
        onRecall={() => setScreen('recall')}
        onCopy={() => setScreen('copy')}
        onSearch={() => setScreen('search')}
        onStats={() => setScreen('stats')}
        onAchievements={() => setScreen('achievements')}
        onSettings={() => setScreen('settings')}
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
