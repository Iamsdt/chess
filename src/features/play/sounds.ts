import type { Color, SoundSettings } from '@/domain'

/**
 * Move sounds, synthesised.
 *
 * **Why there are no audio files.** This repository ships no audio assets, and
 * inventing paths to files that do not exist would give the app a silent failure
 * on every move. The Web Audio API makes them instead: moves are a wooden knock
 * (filtered noise for the contact, a falling sine for the board's body), alerts are
 * short melodic figures. They are offline by construction and tuned by numbers.
 *
 * Everything is lazy and forgiving: the `AudioContext` is created on the first
 * sound (browsers refuse one before a gesture), a browser without Web Audio simply
 * gets silence, and `enabled: false` never constructs anything at all.
 */

export type PlaySound =
  'move' | 'capture' | 'check' | 'castle' | 'promote' | 'game-end' | 'low-time' | 'piece-lost'

/**
 * The notification sounds, switched by `alertSounds`; everything else is a move sound and
 * follows `moveSounds`. Why two switches: the knock on every move is the one people turn off,
 * while "your queen just went" and "one minute left" are the ones worth keeping.
 */
const ALERTS: ReadonlySet<PlaySound> = new Set(['check', 'game-end', 'low-time', 'piece-lost'])

export function isAlertSound(sound: PlaySound): boolean {
  return ALERTS.has(sound)
}

export interface SoundPlayer {
  play: (sound: PlaySound) => void
  /**
   * The sound for a move just played, seen from `you`: an alert when it takes your piece or
   * gives check, otherwise the plain move sound. With alerts off, those moves still knock.
   */
  playMove: (move: MoveForSound, you: Color) => void
  /** Call on unmount; an orphaned `AudioContext` keeps the audio hardware awake. */
  close: () => void
}

/** A melodic notification: alerts are meant to be noticed, so they ring rather than knock. */
interface Tone {
  /** Hertz, in order; a 0 is a rest. */
  readonly notes: readonly number[]
  /** Length of each note, seconds. */
  readonly noteS: number
  readonly type: OscillatorType
  readonly gain: number
}

/**
 * A piece set down on a wooden board: a short burst of filtered noise (the click of contact)
 * over a falling low sine (the board resonating). `hits` > 1 is several pieces in quick
 * succession, which is how a capture and castling sound different from a quiet move.
 */
interface Knock {
  readonly hits: readonly number[]
  /** Centre of the contact click, Hz. Lower is duller and heavier. */
  readonly click: number
  /** Start pitch of the body thump, Hz. */
  readonly body: number
  readonly gain: number
  /** A promotion ends with a small chime on top of the knock. */
  readonly chime?: boolean
}

const KNOCKS: Readonly<Partial<Record<PlaySound, Knock>>> = {
  move: { hits: [0], click: 1500, body: 190, gain: 1 },
  capture: { hits: [0, 0.055], click: 1100, body: 150, gain: 1.25 },
  castle: { hits: [0, 0.13], click: 1500, body: 190, gain: 0.95 },
  promote: { hits: [0], click: 1500, body: 190, gain: 1, chime: true },
}

const TONES: Readonly<Partial<Record<PlaySound, Tone>>> = {
  check: { notes: [659, 880], noteS: 0.14, type: 'triangle', gain: 0.9 },
  'game-end': { notes: [523, 392, 262], noteS: 0.26, type: 'sine', gain: 1 },
  'low-time': { notes: [988, 0, 988, 0, 988], noteS: 0.09, type: 'square', gain: 0.45 },
  'piece-lost': { notes: [587, 392], noteS: 0.2, type: 'triangle', gain: 1 },
}

/** The three styles in settings, as a timbre and a loudness, not three sample packs. */
const STYLE_GAIN: Readonly<Record<SoundSettings['style'], number>> = {
  wood: 1,
  soft: 0.6,
  minimal: 0.35,
}

type AudioContextConstructor = new () => AudioContext

/** Why feature-detected rather than assumed: jsdom has no Web Audio at all, and
 *  older Safari only has the prefixed constructor. */
function audioContextConstructor(): AudioContextConstructor | null {
  const scope = globalThis as {
    AudioContext?: AudioContextConstructor
    webkitAudioContext?: AudioContextConstructor
  }
  return scope.AudioContext ?? scope.webkitAudioContext ?? null
}

export interface SoundPlayerOptions {
  /** Read fresh on every sound, so flipping the switch takes effect immediately. */
  readonly settings: () => SoundSettings
}

export interface MoveForSound {
  readonly color: Color
  readonly isCapture: boolean
  readonly isCastle: boolean
  readonly isCheck: boolean
  readonly promotion?: unknown
}

/** The alert a move deserves from `you`'s side, if any. */
export function alertForMove(move: MoveForSound, you: Color): PlaySound | undefined {
  if (move.isCapture && move.color !== you) return 'piece-lost'
  if (move.isCheck) return 'check'
  return undefined
}

export function createSoundPlayer(options: SoundPlayerOptions): SoundPlayer {
  let context: AudioContext | null = null

  const ensureContext = (): AudioContext | null => {
    if (context !== null) return context
    const Constructor = audioContextConstructor()
    if (Constructor === null) return null
    try {
      context = new Constructor()
    } catch {
      // An audio device that will not open is not a reason to stop the game.
      context = null
    }
    return context
  }

  /** One shared second of white noise, the raw material of every click. */
  let noise: AudioBuffer | null = null
  const noiseBuffer = (audio: AudioContext): AudioBuffer => {
    if (noise !== null && noise.sampleRate === audio.sampleRate) return noise
    const buffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
    const data = buffer.getChannelData(0)
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1
    noise = buffer
    return buffer
  }

  const envelope = (audio: AudioContext, level: number, at: number, decay: number): GainNode => {
    const gain = audio.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    // A 3 ms attack: instant enough to read as a hit, soft enough not to click the speaker.
    gain.gain.exponentialRampToValueAtTime(Math.max(level, 0.0002), at + 0.003)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay)
    gain.connect(audio.destination)
    return gain
  }

  const knock = (audio: AudioContext, spec: Knock, level: number): void => {
    for (const offset of spec.hits) {
      const at = audio.currentTime + 0.005 + offset

      const click = audio.createBufferSource()
      click.buffer = noiseBuffer(audio)
      const band = audio.createBiquadFilter()
      band.type = 'bandpass'
      band.frequency.setValueAtTime(spec.click, at)
      band.Q.setValueAtTime(1.4, at)
      click.connect(band)
      band.connect(envelope(audio, level * 0.9, at, 0.07))
      click.start(at, Math.random() * 0.5)
      click.stop(at + 0.08)

      const body = audio.createOscillator()
      body.type = 'sine'
      body.frequency.setValueAtTime(spec.body, at)
      body.frequency.exponentialRampToValueAtTime(spec.body * 0.55, at + 0.12)
      body.connect(envelope(audio, level, at, 0.18))
      body.start(at)
      body.stop(at + 0.2)
    }
    if (spec.chime === true) {
      ring(audio, { notes: [784, 1047], noteS: 0.12, type: 'sine', gain: 0.6 }, level, 0.12)
    }
  }

  const ring = (audio: AudioContext, tone: Tone, level: number, delay = 0): void => {
    tone.notes.forEach((frequency, index) => {
      if (frequency === 0) return
      const at = audio.currentTime + 0.005 + delay + index * tone.noteS
      const oscillator = audio.createOscillator()
      oscillator.type = tone.type
      oscillator.frequency.setValueAtTime(frequency, at)
      oscillator.connect(envelope(audio, level * tone.gain, at, tone.noteS * 1.6))
      oscillator.start(at)
      oscillator.stop(at + tone.noteS * 1.7)
    })
  }

  const play = (sound: PlaySound): void => {
    const settings = options.settings()
    const wanted = isAlertSound(sound) ? settings.alertSounds : settings.moveSounds
    if (!wanted || settings.volume <= 0) return
    const audio = ensureContext()
    if (audio === null) return
    if (audio.state === 'suspended') void audio.resume()

    const level = (settings.volume / 100) * STYLE_GAIN[settings.style]
    const knockSpec = KNOCKS[sound]
    if (knockSpec !== undefined) {
      knock(audio, knockSpec, level * knockSpec.gain * 0.8)
      return
    }
    const tone = TONES[sound]
    if (tone !== undefined) ring(audio, tone, level * 0.3)
  }

  return {
    play,

    playMove: (move, you) => {
      const alert = alertForMove(move, you)
      if (alert !== undefined && options.settings().alertSounds) play(alert)
      else play(soundForMove({ ...move, isCheck: false }))
    },

    close: () => {
      const audio = context
      context = null
      if (audio !== null) void audio.close()
    },
  }
}

/** Which sound a completed move deserves. Separate from the player so the mapping
 *  is a value the tests can read rather than a branch inside an effect. */
export function soundForMove(move: {
  readonly isCapture: boolean
  readonly isCastle: boolean
  readonly isCheck: boolean
  readonly promotion?: unknown
}): PlaySound {
  if (move.isCheck) return 'check'
  if (move.promotion !== undefined) return 'promote'
  if (move.isCapture) return 'capture'
  if (move.isCastle) return 'castle'
  return 'move'
}
