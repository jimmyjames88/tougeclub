// Engine pulses are placed over two crank turns. Small differences in the
// exhaust paths color the harmonics, especially on the flat-four.
const engines = {
  hachi: { pulses: [0, 0.256, 0.49, 0.761], brightness: 0.74 },
  gc8: { pulses: [0, 0.191, 0.478, 0.702], brightness: 0.67 },
  evo: { pulses: [0, 0.24, 0.499, 0.73], brightness: 0.78 },
  skyline: { pulses: [0, 0.16, 0.326, 0.5, 0.656, 0.832], brightness: 0.71 },
  silvia: { pulses: [0, 0.26, 0.485, 0.755], brightness: 0.68 },
  integra: { pulses: [0, 0.255, 0.51, 0.755], brightness: 0.79, lift: 5700 },
  civic: { pulses: [0, 0.258, 0.503, 0.75], brightness: 0.77, lift: 5450 },
  s2000: { pulses: [0, 0.252, 0.496, 0.75], brightness: 0.83, lift: 6100 },
  supra: { pulses: [0, 0.158, 0.34, 0.496, 0.68, 0.845], brightness: 0.65 },
  rx7: { pulses: [0, 0.224, 0.497, 0.724], brightness: 0.85 },
}
const clamp = (x) => Math.max(0, Math.min(x, 1))
const cooldowns = { crash: 0.19, horn: 0.3, shift: 0.14, finish: 0.5 }

function engineWave(ctx, engine) {
  const real = new Float32Array(33),
    imag = new Float32Array(33)
  const { pulses, brightness } = engine
  for (let h = 1; h < real.length; h++) {
    const falloff = brightness ** (h * 0.44)
    pulses.forEach((offset, i) => {
      const a = Math.PI * 2 * h * offset
      const volume = falloff * [1, 0.78, 0.92, 0.88, 0.84, 0.95][i]
      real[h] += Math.cos(a) * volume
      imag[h] += Math.sin(a) * volume
    })
  }
  return ctx.createPeriodicWave(real, imag)
}

export class AudioFX {
  constructor() {
    this.muted = false
    this.paused = false
    this.lastUpdate = -Infinity
    this.lastStep = -Infinity
    this.lastPlay = new Map()
    this.resetPowertrain()
    this.waves = new Map()
  }

  resetPowertrain() {
    this.gear = 0
    this.shiftEnd = 0
    this.boost = 0
    this.lastThrottle = 0
    this.lastVent = -Infinity
    this.turbo = 0
  }

  start() {
    const Engine = globalThis.AudioContext || globalThis.webkitAudioContext
    if (!Engine) return
    if (!this.ctx) {
      try {
        this.ctx = new Engine()
      } catch {
        // Leave gameplay available if the device has no audio output.
        return
      }
      this.setup()
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {})
  }

  setup() {
    const c = this.ctx
    this.master = c.createGain()
    this.master.gain.value = this.muted || this.paused ? 0 : 0.76
    const limiter = c.createDynamicsCompressor()
    limiter.threshold.value = -12
    limiter.knee.value = 6
    limiter.ratio.value = 6
    limiter.attack.value = 0.003
    limiter.release.value = 0.18
    this.master.connect(limiter).connect(c.destination)

    this.noise = c.createBuffer(1, 2 * c.sampleRate, c.sampleRate)
    const samples = this.noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

    this.motor = this.voice('sine', 8)
    this.exhaust = this.voice('triangle', 32)
    this.intake = this.voice('bandpass', 280, 1.7)
    this.whine = this.voice('sine', 580)
    this.compressor = this.voice('bandpass', 1100, 1.45)
    this.road = this.voice('lowpass', 910)
    this.squeal = this.voice('triangle', 820)
    this.rubber = this.voice('bandpass', 1400, 3)
    for (const v of [
      this.motor,
      this.exhaust,
      this.intake,
      this.whine,
      this.compressor,
      this.road,
      this.squeal,
      this.rubber,
    ]) {
      v.source.start()
    }
  }

  voice(type, frequency, q = 0.7) {
    const c = this.ctx
    const amp = c.createGain()
    amp.gain.value = 0
    amp.connect(this.master)
    let source, pitch
    if (type === 'lowpass' || type === 'bandpass') {
      source = c.createBufferSource()
      source.buffer = this.noise
      source.loop = true
      const filter = c.createBiquadFilter()
      filter.type = type
      filter.Q.value = q
      source.connect(filter).connect(amp)
      pitch = filter.frequency
    } else {
      source = c.createOscillator()
      source.type = type
      source.connect(amp)
      pitch = source.frequency
    }
    pitch.value = frequency
    return { source, pitch, gain: amp.gain }
  }

  mute(value) {
    this.muted = Boolean(value)
    if (this.muted || this.paused) this.resetPowertrain()
    if (this.ctx) {
      this.master.gain.setTargetAtTime(this.muted || this.paused ? 0 : 0.76, this.ctx.currentTime, 0.016)
    }
  }

  // Pressure follows exhaust flow with a little lag. A lift vents the
  // manifold, while the turbine keeps some speed between gears.
  spool(t, dt, rev, throttle, upshift) {
    const lift = (throttle < 0.25 && this.lastThrottle >= 0.25) || this.lastThrottle - throttle > 0.4
    if ((lift || upshift) && this.boost > 0.27 && t - this.lastVent > 0.22) {
      const pressure = this.boost * (lift ? 1 : 0.6)
      this.lastVent = t
      this.burst('bandpass', 5100, 980, 0.39 * pressure, 0.32 + 0.38 * pressure, 0, 0.018)
      // Short, progressively softer pulses of compressor flutter.
      for (let i = 0; i < (pressure > 0.6 ? 3 : 1); i++) {
        const pitch = (2450 + 400 * pressure) * 0.88 ** i
        this.burst(
          'bandpass',
          pitch,
          pitch * 0.58,
          0.28 * pressure * 0.63 ** i,
          0.23,
          0.052 + 0.079 * i,
          0.016,
          5,
        )
      }
      this.boost *= lift ? 0.32 : 0.72
    }
    this.lastThrottle = throttle
    const size = this.turbo - 1
    const flow = clamp((rev - 0.26 - size * 0.035) / 0.41)
    const target = t < this.shiftEnd ? 0 : flow * throttle
    const lag = target > this.boost ? 0.21 + 0.055 * size : 0.32
    this.boost += (target - this.boost) * (1 - Math.exp(-dt / lag))
  }

  update({
    speed = 0,
    driving,
    skid,
    walking,
    sprinting,
    paused,
    throttle = 0,
    rpm = 850,
    redline = 8000,
    type,
    turbo = 0,
    gear = 0,
  }) {
    if (this.paused !== Boolean(paused)) {
      this.paused = Boolean(paused)
      this.mute(this.muted)
      this.lastUpdate = -Infinity
    }
    if (!this.ctx || paused || this.muted) return
    const t = this.ctx.currentTime
    if (t - this.lastUpdate < 0.019) return
    const dt = Math.min(0.1, t - this.lastUpdate)
    this.lastUpdate = t

    const engine = engines[type] || engines.hachi
    const stage = driving && gear > 0 ? turbo : 0
    if (this.engine !== engine || this.turbo !== stage || !driving) this.resetPowertrain()
    this.turbo = stage
    if (driving && this.engine !== engine) {
      if (!this.waves.has(engine)) this.waves.set(engine, engineWave(this.ctx, engine))
      this.motor.source.setPeriodicWave(this.waves.get(engine))
      this.engine = engine
      this.gear = gear
    }
    if (driving && this.gear && gear && this.gear !== gear) this.play('shift')
    if (stage) this.spool(t, dt, rpm / redline, clamp(throttle), this.gear > 0 && gear > this.gear)
    this.gear = driving ? gear : 0
    const load = driving && t >= this.shiftEnd ? clamp(throttle || 0) : 0
    const kmh = Math.abs(speed)
    const rev = clamp((rpm - 850) / 8400)
    const lift = engine.lift ? clamp((rpm - engine.lift) / 320) : 0
    const cycle = Math.max(760, rpm) / 120 + Math.sin(t * 16) * 0.12
    const pulse = cycle * engine.pulses.length
    const slide = driving && skid ? clamp(kmh / 26) : 0

    function adjust(voice, pitch, volume, lag = 0.055) {
      if (volume || voice.gain.value > 0.0001) {
        voice.pitch.setTargetAtTime(pitch, t, lag)
        voice.gain.setTargetAtTime(volume, t, lag)
      }
    }
    // A detuned exhaust layer adds a slight beat to the idle. High-lift cams
    // brighten the intake and reveal a stronger upper harmonic at high rpm.
    adjust(this.motor, cycle, driving ? 0.042 + rev * 0.033 + load * 0.071 : 0)
    const ratio = type === 'gc8' ? 0.502 : type === 'rx7' ? 1.996 : 0.996
    adjust(this.exhaust, pulse * ratio, driving ? 0.013 + load * 0.018 : 0)
    adjust(this.intake, 180 + pulse * (3.7 + lift), driving ? 0.045 + load * (0.091 + lift * 0.06) : 0)
    const pressure = this.boost * (1 + 0.12 * (stage - 1))
    adjust(this.compressor, 1050 + this.boost * 2450, pressure * (0.05 + load * 0.095))
    if (gear < 0) {
      adjust(this.whine, 220 + kmh * 13, driving ? 0.02 * clamp(kmh / 18) : 0)
    } else if (stage) {
      const pitch = 650 + (1390 - 110 * stage) * this.boost + 520 * rev
      adjust(this.whine, pitch, pressure * (0.009 + 0.013 * load), 0.07)
    } else {
      adjust(this.whine, pulse * 3, load * lift * 0.015)
    }
    adjust(this.road, 510 + kmh * 4, driving ? 0.14 * clamp(kmh / 155) : 0)
    const slip = Math.sin(t * 34) * 57 + Math.sin(t * 17.6) * 33
    adjust(this.squeal, 614 + 1.2 * kmh + slip, slide * 0.04, 0.03)
    adjust(this.rubber, 1080 + kmh * 2 + slip * 2, slide * 0.285, 0.037)

    if (!driving && walking && t - this.lastStep > (sprinting ? 0.202 : 0.315)) {
      this.lastStep = t
      const variation = 0.87 + Math.random() * 0.26
      this.burst('lowpass', 940 * variation, 230, 0.29, 0.115)
      this.burst('sine', 128 * variation, 62, 0.145, 0.09)
    }
  }

  burst(type, from, to, gain, length, delay = 0, attack = 0.003, q = 0.7) {
    const t = this.ctx.currentTime + delay
    const v = this.voice(type, from, q)
    v.pitch.setValueAtTime(from, t)
    v.pitch.exponentialRampToValueAtTime(to, t + length)
    v.gain.setValueAtTime(0, t)
    v.gain.linearRampToValueAtTime(gain, t + attack)
    v.gain.exponentialRampToValueAtTime(0.0001, t + length)
    v.source.start(t, v.source.buffer ? Math.random() : 0)
    v.source.stop(t + length + 0.01)
  }

  play(name) {
    if (!this.ctx || this.muted || this.paused) return
    const t = this.ctx.currentTime
    const cooldown = cooldowns[name] || 0.045
    if (t - this.lastPlay.get(name) < cooldown) return
    this.lastPlay.set(name, t)
    const hit = this.burst.bind(this)
    switch (name) {
      case 'horn':
        hit('sawtooth', 355, 350, 0.093, 0.34, 0, 0.09)
        hit('triangle', 443, 439, 0.12, 0.33, 0.005, 0.08)
        break
      case 'shift':
        this.shiftEnd = t + 0.105
        hit('lowpass', 1450, 185, 0.31, 0.17)
        hit('sine', 128, 51, 0.115, 0.135, 0.026)
        break
      case 'cash':
        hit('bandpass', 3650, 970, 0.25, 0.13)
        hit('sine', 1340, 1338, 0.125, 0.6, 0.045)
        hit('sine', 2885, 2882, 0.04, 0.37, 0.045)
        hit('lowpass', 2160, 420, 0.34, 0.15, 0.155)
        break
      case 'checkpoint':
        hit('sine', 480, 1210, 0.17, 0.235, 0, 0.06)
        hit('sine', 1210, 1203, 0.078, 0.32, 0.202)
        break
      case 'finish':
        hit('bandpass', 680, 3700, 0.27, 0.62, 0, 0.17)
        hit('sine', 390, 1590, 0.135, 0.35, 0, 0.125)
        hit('sine', 1530, 1500, 0.11, 0.83, 0.227)
        hit('sine', 3204, 3150, 0.04, 0.64, 0.233)
        break
      case 'crash':
        hit('sine', 187, 51, 0.28, 0.26)
        hit('lowpass', 3700, 290, 0.57, 0.48)
        hit('bandpass', 820, 1760, 0.41, 0.24, 0.044)
        hit('bandpass', 4700, 3150, 0.11, 0.38, 0.14)
        break
      case 'door':
        hit('lowpass', 2700, 650, 0.26, 0.072)
        hit('sine', 123, 48, 0.18, 0.175, 0.12)
        hit('lowpass', 1310, 120, 0.34, 0.21, 0.12)
        break
      case 'click':
        hit('triangle', 950, 495, 0.14, 0.075)
        hit('bandpass', 3190, 1200, 0.13, 0.048)
        break
    }
  }
}
