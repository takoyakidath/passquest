import { useEffect, useRef, useState } from 'react'
import { CHOICE_LABELS, shuffle } from '../data'
import { COPY_TERMS, isCorrectTyping, normalizeTyping, TERM_QUESTIONS, type CopyTerm } from '../typing'
import { read, write } from '../storage'
import { Icon, QuestionBody, TopBar } from '../ui'

/** IME 変換中の Enter を答えとして扱わない */
const composing = (e: React.KeyboardEvent) => e.nativeEvent.isComposing || e.keyCode === 229

const inputProps = {
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'off',
  spellCheck: false,
} as const

/* ---------- 用語タイピング（思い出して打つ） ---------- */

const RECALL_COUNT = 10
/** ヒント段階ごとの得点倍率：なし／文字数と頭文字／選択肢を表示 */
const HINT_RATE = [1, 0.7, 0.4]

/** 難しさ：はじめから出しておくヒントの段階。最初はやさしいから始めて挫折しにくくする */
const LEVELS = [
  { hint: 2, label: 'やさしい', desc: '選択肢を見ながら打てます' },
  { hint: 1, label: 'ふつう', desc: '文字数と頭文字のヒントつきです' },
  { hint: 0, label: 'むずかしい', desc: 'ヒントなしで思い出します' },
] as const
const LEVEL_KEY = 'passquest:v1:recall-level'
/** この問題数以上正解したら、ひとつ上の難しさをすすめる */
const LEVEL_UP_AT = 8

type RecallResult = { id: string; input: string; correct: boolean; selfJudged: boolean; points: number }

function recallPoints(seconds: number, hint: number) {
  const speed = Math.max(0, 30 - Math.floor(seconds)) * 3
  return Math.round((100 + speed) * HINT_RATE[hint])
}

export function RecallGame(props: {
  best: number
  onRecord: (id: string, correct: boolean, xp: number) => void
  onFinish: (score: number) => void
  onQuit: () => void
}) {
  const [ids, setIds] = useState(() => shuffle(TERM_QUESTIONS).slice(0, RECALL_COUNT))
  const [index, setIndex] = useState(0)
  const [input, setInput] = useState('')
  const [level, setLevel] = useState(() => {
    const v = read<number>(LEVEL_KEY, 0)
    return v >= 0 && v < LEVELS.length ? v : 0
  })
  const baseHint = LEVELS[level].hint
  const [hint, setHint] = useState<number>(baseHint)
  const [current, setCurrent] = useState<RecallResult | null>(null)
  const [results, setResults] = useState<RecallResult[]>([])
  const [startedAt, setStartedAt] = useState(() => Date.now())
  const [finished, setFinished] = useState(false)
  const [prevBest, setPrevBest] = useState(props.best)
  const inputRef = useRef<HTMLInputElement>(null)
  const nextRef = useRef<HTMLButtonElement>(null)

  const q = ids[index]
  const answer = q?.choices[q.answer] ?? ''
  const score = results.reduce((s, r) => s + r.points, 0)

  useEffect(() => {
    if (current) nextRef.current?.focus()
    else inputRef.current?.focus()
  }, [current, index])

  const submit = (pass = false) => {
    if (current || (!pass && input.trim() === '')) return
    const correct = !pass && isCorrectTyping(input, answer)
    const seconds = (Date.now() - startedAt) / 1000
    setCurrent({ id: q.id, input: pass ? '' : input, correct, selfJudged: false, points: correct ? recallPoints(seconds, hint) : 0 })
  }

  const judgeAsCorrect = () => {
    if (!current) return
    setCurrent({ ...current, correct: true, selfJudged: true, points: Math.round(50 * HINT_RATE[hint]) })
  }

  const next = () => {
    if (!current) return
    props.onRecord(current.id, current.correct, current.correct ? 15 : 1)
    const all = [...results, current]
    setResults(all)
    setCurrent(null)
    setInput('')
    setHint(baseHint)
    if (index + 1 >= ids.length) {
      setFinished(true)
      props.onFinish(all.reduce((s, r) => s + r.points, 0))
    } else {
      setIndex(index + 1)
      setStartedAt(Date.now())
    }
  }

  const changeLevel = (l: number) => {
    setLevel(l)
    write(LEVEL_KEY, l)
    // 答える前なら、ヒントを増やす方向だけすぐ反映する（見たヒントは取り消せない）
    if (!current) setHint((h) => Math.max(h, LEVELS[l].hint))
  }

  const restart = () => {
    setIds(shuffle(TERM_QUESTIONS).slice(0, RECALL_COUNT))
    setPrevBest(props.best)
    setIndex(0)
    setResults([])
    setHint(baseHint)
    setFinished(false)
    setStartedAt(Date.now())
  }

  if (finished) {
    const okCount = results.filter((r) => r.correct).length
    return (
      <main className="page">
        <TopBar title="用語タイピング 結果" onBack={props.onQuit} />
        <section className="score">
          <div className="score-big">
            {score}
            <small> 点</small>
          </div>
          <div className="score-rate">
            {okCount} / {results.length} 問正解
          </div>
          {okCount >= LEVEL_UP_AT && level < LEVELS.length - 1 && (
            <div className="nl-alert level-up-note">
              <Icon name="arrow_upward" fill />
              <p>
                よくできました。次は「{LEVELS[level + 1].label}」に挑戦してみましょう。
                <button className="link" onClick={() => changeLevel(level + 1)}>
                  「{LEVELS[level + 1].label}」にする
                </button>
              </p>
            </div>
          )}
          <div className="score-sub">
            {score > prevBest ? <span className="new-record">ベスト更新！</span> : <span>ベスト {prevBest}点</span>}
            <span>獲得 {results.reduce((s, r) => s + (r.correct ? 15 : 1), 0)} XP</span>
          </div>
        </section>
        <ul className="typing-review">
          {results.map((r, i) => {
            const rq = ids[i]
            return (
              <li key={r.id} className={r.correct ? 'ok' : 'ng'}>
                <Icon name={r.correct ? 'check_circle' : 'cancel'} fill className="mark" />
                <span className="term">{rq.choices[rq.answer]}</span>
                <span className="muted small">
                  {r.input ? `入力：${r.input}` : 'パス'}
                  {r.selfJudged && '（自己判定）'} ・ {r.points}点
                </span>
              </li>
            )
          })}
        </ul>
        <div className="actions">
          <button className="primary" onClick={restart}>
            もう一回
          </button>
          <button className="secondary" onClick={props.onQuit}>
            ホームへ
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="page">
      <TopBar title={`用語タイピング ${index + 1} / ${ids.length}`} onBack={props.onQuit} backLabel="やめる">
        <span className="score-chip">{score}点</span>
      </TopBar>

      <div className="level-picker" role="radiogroup" aria-label="難しさ">
        {LEVELS.map((l, i) => (
          <button
            key={l.label}
            type="button"
            role="radio"
            aria-checked={level === i}
            className={level === i ? 'on' : ''}
            onClick={() => changeLevel(i)}
          >
            {l.label}
          </button>
        ))}
      </div>
      {index === 0 && !current && (
        <p className="small muted level-desc">{LEVELS[level].desc}。慣れたら難しさを上げると高得点になります。</p>
      )}

      <QuestionBody q={q} />

      {hint >= 1 && !current && (
        <p className="hint">
          ヒント：{normalizeTyping(answer).length}文字前後・「{answer.slice(0, 1)}」から始まる
        </p>
      )}
      {hint >= 2 && (
        <ol className="hint-choices">
          {q.choices.map((c, i) => (
            <li key={i}>
              {CHOICE_LABELS[i]} {c}
            </li>
          ))}
        </ol>
      )}

      <form
        className="typing-form"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <input
          ref={inputRef}
          className="typing-input"
          value={input}
          disabled={!!current}
          placeholder="用語を入力"
          enterKeyHint="done"
          aria-label="答えの用語"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (!composing(e)) submit()
            }
          }}
          {...inputProps}
        />
        {!current && (
          <div className="typing-actions">
            <button type="submit" className="primary" disabled={input.trim() === ''}>
              答える
            </button>
            <div className="typing-sub">
              <button type="button" className="secondary" disabled={hint >= 2} onClick={() => setHint(hint + 1)}>
                {hint === 0 ? 'ヒント（-30%）' : hint === 1 ? '選択肢を見る（-60%）' : '選択肢を表示中'}
              </button>
              <button type="button" className="secondary" onClick={() => submit(true)}>
                パス
              </button>
            </div>
          </div>
        )}
      </form>

      {current && (
        <div className={`verdict ${current.correct ? 'ok' : 'ng'}`} role="status">
          <div className="verdict-head">
            <strong>
              <Icon name={current.correct ? 'check_circle' : 'cancel'} fill />
              {current.correct ? (current.selfJudged ? '正解（自己判定）' : '正解') : '不正解'}
            </strong>
            <span className="xp-gain">+{current.points}点</span>
          </div>
          <span>
            正解は「{answer}」{current.input && !current.correct && `（入力：${current.input}）`}
          </span>
          {!current.correct && current.input && (
            <button className="link" onClick={judgeAsCorrect}>
              表記ゆれ・OCRの誤字なので正解にする
            </button>
          )}
          <span className="muted small">解説は未収録です。</span>
          <button ref={nextRef} className="primary verdict-next" onClick={next}>
            {index + 1 >= ids.length ? '結果を見る' : '次へ'}
          </button>
        </div>
      )}
    </main>
  )
}

/* ---------- 写して打つ（60秒タイムアタック） ---------- */

const COPY_SECONDS = 60

const termLength = (t: CopyTerm) => t.text.replace(/\s/g, '').length

export function CopyGame(props: {
  best: number
  onFinish: (score: number, words: number) => void
  onQuit: () => void
}) {
  const [phase, setPhase] = useState<'ready' | 'play' | 'done'>('ready')
  const [deck, setDeck] = useState<CopyTerm[]>(() => shuffle(COPY_TERMS))
  const [pos, setPos] = useState(0)
  const [input, setInput] = useState('')
  const [score, setScore] = useState(0)
  const [words, setWords] = useState(0)
  const [skips, setSkips] = useState(0)
  const [endsAt, setEndsAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [prevBest, setPrevBest] = useState(props.best)
  const inputRef = useRef<HTMLInputElement>(null)
  const term = deck[pos % deck.length]
  const remaining = Math.max(0, Math.ceil((endsAt - now) / 1000))

  useEffect(() => {
    if (phase !== 'play') return
    const t = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(t)
  }, [phase])

  useEffect(() => {
    if (phase === 'play' && now >= endsAt) {
      setPhase('done')
      props.onFinish(score, words)
    }
  }, [phase, now, endsAt, score, words, props])

  useEffect(() => {
    if (phase === 'play') inputRef.current?.focus()
  }, [phase])

  const start = () => {
    setPrevBest(props.best)
    setDeck(shuffle(COPY_TERMS))
    setPos(0)
    setInput('')
    setScore(0)
    setWords(0)
    setSkips(0)
    const t = Date.now()
    setNow(t)
    setEndsAt(t + COPY_SECONDS * 1000)
    setPhase('play')
  }

  const check = (value: string) => {
    if (normalizeTyping(value) === normalizeTyping(term.text)) {
      setScore((s) => s + termLength(term))
      setWords((w) => w + 1)
      setPos((p) => p + 1)
      setInput('')
    }
  }

  const skip = () => {
    setSkips((s) => s + 1)
    setPos((p) => p + 1)
    setInput('')
    inputRef.current?.focus()
  }

  if (phase === 'ready') {
    return (
      <main className="page">
        <TopBar title="写して打つ" onBack={props.onQuit} />
        <section className="intro">
          <p>
            表示された用語を{COPY_SECONDS}秒間でできるだけたくさん打ちます。打ち切った用語の文字数がスコアです。
          </p>
          <ul className="small muted">
            <li>ひらがな・カタカナ、全角・半角、大文字・小文字の違いは区別しません</li>
            <li>漢字はかな漢字変換して確定してください</li>
            <li>正解の用語には、その意味（過去問の問題文）を一緒に表示します</li>
          </ul>
          {props.best > 0 && <p>ベスト：{props.best}文字</p>}
        </section>
        <div className="actions">
          <button className="primary" onClick={start}>
            スタート
          </button>
        </div>
      </main>
    )
  }

  if (phase === 'done') {
    return (
      <main className="page">
        <TopBar title="写して打つ 結果" onBack={props.onQuit} />
        <section className="score">
          <div className="score-big">
            {score}
            <small> 文字</small>
          </div>
          <div className="score-rate">
            {words}語 ・ スキップ {skips}
          </div>
          <div className="score-sub">
            {score > prevBest ? <span className="new-record">ベスト更新！</span> : <span>ベスト {prevBest}文字</span>}
            <span>獲得 {Math.floor(score / 5)} XP</span>
          </div>
        </section>
        <div className="actions">
          <button className="primary" onClick={start}>
            もう一回
          </button>
          <button className="secondary" onClick={props.onQuit}>
            ホームへ
          </button>
        </div>
      </main>
    )
  }

  return (
    <main className="page">
      <TopBar title="写して打つ" onBack={props.onQuit} backLabel="やめる">
        <span className="score-chip">{score}文字</span>
      </TopBar>
      <div className="timer" aria-label={`残り${remaining}秒`}>
        <div className="timer-bar" style={{ width: `${((endsAt - now) / (COPY_SECONDS * 1000)) * 100}%` }} />
        <span>{remaining}秒</span>
      </div>
      <section className="copy-target">
        <div className="copy-term">{term.text}</div>
        {term.meaning && <p className="copy-meaning">{term.meaning}</p>}
      </section>
      <input
        ref={inputRef}
        className="typing-input"
        value={input}
        placeholder="ここに入力"
        aria-label="表示された用語を入力"
        onChange={(e) => {
          setInput(e.target.value)
          if (!(e.nativeEvent as InputEvent).isComposing) check(e.target.value)
        }}
        onCompositionEnd={(e) => check(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !composing(e)) {
            e.preventDefault()
            check(input)
          }
        }}
        {...inputProps}
      />
      <div className="typing-sub">
        <button className="secondary" onClick={skip}>
          スキップ
        </button>
      </div>
    </main>
  )
}
