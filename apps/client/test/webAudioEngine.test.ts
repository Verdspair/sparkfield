import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEventBus, NullAudioAdapter } from '@pkg/contracts';
import {
  AUDIO_PREFS_STORAGE_KEY,
  BGM_TRACK_PATHS,
  DEFAULT_AUDIO_SETTINGS,
  SFX_PATHS,
  WebAudioEngine,
  resolveAdaptiveBgmTrack,
} from '../src/audio/WebAudioEngine.js';

function createFakeAudioParam(initialValue = 0) {
  const param = {
    value: initialValue,
    setValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    linearRampToValueAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    setTargetAtTime: vi.fn((val: number) => {
      param.value = val;
    }),
    cancelScheduledValues: vi.fn(),
  };
  return param;
}

function mockWebAudio() {
  const createdGains: Array<{ gain: ReturnType<typeof createFakeAudioParam>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }> = [];
  const createdFilters: Array<{ type: string; Q: ReturnType<typeof createFakeAudioParam>; frequency: ReturnType<typeof createFakeAudioParam>; connect: ReturnType<typeof vi.fn> }> = [];
  const createdSources: Array<{ buffer: unknown; loop: boolean; playbackRate: ReturnType<typeof createFakeAudioParam>; connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn>; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn>; onended: (() => void) | null }> = [];

  function MockAudioContext() {
    return {
      state: 'running',
      currentTime: 10,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      close: vi.fn().mockResolvedValue(undefined),
      decodeAudioData: vi.fn(async (bytes: ArrayBuffer) => {
        const url = urlsByBytes.get(bytes);
        if (url && decodeFailures.has(url)) throw new Error('decode failed');
        return { duration: 4, url };
      }),
      createDynamicsCompressor: () => ({
        threshold: createFakeAudioParam(-12),
        knee: createFakeAudioParam(18),
        ratio: createFakeAudioParam(4),
        attack: createFakeAudioParam(0.005),
        release: createFakeAudioParam(0.15),
        connect: vi.fn(),
      }),
      createGain: () => {
        const g = {
          gain: createFakeAudioParam(1),
          connect: vi.fn(),
          disconnect: vi.fn(),
        };
        createdGains.push(g);
        return g;
      },
      createBiquadFilter: () => {
        const f = {
          type: 'lowpass',
          Q: createFakeAudioParam(0.7),
          frequency: createFakeAudioParam(20000),
          connect: vi.fn(),
        };
        createdFilters.push(f);
        return f;
      },
      createBufferSource: () => {
        const s = {
          buffer: null,
          loop: false,
          playbackRate: createFakeAudioParam(1),
          connect: vi.fn(),
          disconnect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
          onended: null as (() => void) | null,
        };
        createdSources.push(s);
        return s;
      },
    };
  }

  const urlsByBytes = new Map<ArrayBuffer, string>();
  const missing = new Set<string>();
  const decodeFailures = new Set<string>();
  const deferred = new Map<string, Promise<void>>();
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const pause = deferred.get(url);
    if (pause && init?.signal) {
      const signal = init.signal;
      await new Promise<void>((resolve, reject) => {
        const abort = () => reject(new DOMException('aborted', 'AbortError'));
        if (signal.aborted) { abort(); return; }
        signal.addEventListener('abort', abort, { once: true });
        void pause.then(() => {
          signal.removeEventListener('abort', abort);
          resolve();
        }, reject);
      });
    } else if (pause) {
      await pause;
    }
    const bytes = new ArrayBuffer(8);
    urlsByBytes.set(bytes, url);
    return { ok: !missing.has(url), arrayBuffer: async () => bytes };
  });
  vi.stubGlobal('window', { AudioContext: MockAudioContext });
  vi.stubGlobal('fetch', fetchMock);
  return { createdGains, createdFilters, createdSources, missing, decodeFailures, deferred, fetchMock };
}

describe('WebAudioEngine & adaptive audio contracts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('defines exact paths for all 5 BGM tracks and 37 SFX clips', () => {
    expect(Object.keys(BGM_TRACK_PATHS)).toHaveLength(5);
    expect(Object.keys(SFX_PATHS)).toHaveLength(37);
    expect(SFX_PATHS.countdown_tick).toBe('/audio/sfx/sfx_countdown_tick.mp3');
    expect(SFX_PATHS.countdown_urgent).toBe('/audio/sfx/sfx_countdown_urgent.mp3');
    expect(BGM_TRACK_PATHS.lobby).toBe('/audio/bgm/bgm_lobby.mp3');
    expect(BGM_TRACK_PATHS.overtime).toBe('/audio/bgm/bgm_overtime.mp3');
    expect(SFX_PATHS.star_up_3).toBe('/audio/sfx/sfx_star_up_3.mp3');
    expect(SFX_PATHS.answer_correct).toBe('/audio/sfx/sfx_answer_correct.mp3');
    expect(SFX_PATHS.trait_up).toBe('/audio/sfx/sfx_trait_up.mp3');
    expect(SFX_PATHS.victory_fanfare).toBe('/audio/sfx/sfx_victory_fanfare.mp3');
  });

  it('resolves 5-state adaptive BGM tracks accurately for lobby, quick, standard, deep, and overtime', () => {
    expect(resolveAdaptiveBgmTrack({ scene: 'lobby' })).toBe('lobby');
    expect(resolveAdaptiveBgmTrack({ scene: 'subpage', roundIndex: 7, totalRounds: 8 })).toBe('lobby');

    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 1, totalRounds: 6 })).toBe('early');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 2, totalRounds: 6 })).toBe('early');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 3, totalRounds: 6 })).toBe('mid');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 4, totalRounds: 6 })).toBe('mid');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 5, totalRounds: 6 })).toBe('late');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 6, totalRounds: 6 })).toBe('late');

    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 2, totalRounds: 8 })).toBe('early');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 3, totalRounds: 8 })).toBe('early');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 5, totalRounds: 8 })).toBe('mid');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 6, totalRounds: 8 })).toBe('mid');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 8, totalRounds: 8 })).toBe('late');

    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 4, totalRounds: 12 })).toBe('early');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 5, totalRounds: 12 })).toBe('mid');
    expect(resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 10, totalRounds: 12 })).toBe('late');

    expect(
      resolveAdaptiveBgmTrack({ scene: 'match', roundIndex: 1, totalRounds: 8, isOvertime: true }),
    ).toBe('overtime');
  });

  it('degrades safely without AudioContext and manages settings persistence', async () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storage.set(k, v);
        },
      },
    });

    const engine = new WebAudioEngine();
    const bus = new AudioEventBus();
    bus.setAdapter(engine);

    expect(engine.getSettings()).toEqual(DEFAULT_AUDIO_SETTINGS);
    const seen: boolean[] = [];
    const unsub = engine.subscribe((s) => seen.push(s.muted));

    engine.updateSettings({ masterVolume: 1.5, bgmVolume: -0.2, sfxVolume: 0.64, muted: true });
    expect(engine.getSettings()).toEqual({
      masterVolume: 1,
      bgmVolume: 0,
      sfxVolume: 0.64,
      muted: true,
    });
    expect(seen).toEqual([true]);
    expect(JSON.parse(storage.get(AUDIO_PREFS_STORAGE_KEY)!)).toEqual(engine.getSettings());

    await engine.unlock();
    bus.emit('onBgmContext', { scene: 'match', roundIndex: 7, totalRounds: 8, phase: 'learning' });
    expect(engine.getActiveBgmTrack()).toBe('late');
    expect(engine.isFocusDucking()).toBe(true);

    bus.emit('onBgmContext', { scene: 'match', roundIndex: 7, totalRounds: 8, phase: 'strategy' });
    expect(engine.isFocusDucking()).toBe(false);

    bus.emit('onShopAction', { action: 'reroll' });
    bus.emit('onCombatHit', { damageType: 'physical' });
    bus.emit('onLearningFeedback', { correct: true });
    bus.emit('onUiFeedback', { kind: 'trait_up' });
    bus.emit('onUiFeedback', { kind: 'victory_fanfare' });
    engine.playPreviewSfx();

    unsub();
    engine.dispose();

    const nullBus = new AudioEventBus();
    nullBus.setAdapter(NullAudioAdapter);
    nullBus.emit('onBgmContext', { scene: 'lobby' });
  });

  it('drives Web Audio bus, focus lowpass ducking, crossfade, and hit cooldown with mocked AudioContext', async () => {
    const { createdGains, createdFilters, createdSources } = mockWebAudio();

    const engine = new WebAudioEngine();
    engine.onBgmContext({ scene: 'match', roundIndex: 1, totalRounds: 8, phase: 'strategy' });
    await vi.waitFor(() => expect(createdSources.length).toBe(1));
    expect(createdFilters[0]!.frequency.value).toBe(20000);

    engine.onBgmContext({ scene: 'match', roundIndex: 1, totalRounds: 8, phase: 'learning' });
    expect(createdFilters[0]!.frequency.value).toBe(2400);
    expect(createdGains[2]!.gain.value).toBeCloseTo(0.48, 4);

    engine.onBgmContext({ scene: 'match', roundIndex: 7, totalRounds: 8, phase: 'battle', isOvertime: true });
    expect(createdFilters[0]!.frequency.value).toBe(20000);
    expect(createdGains[2]!.gain.value).toBeCloseTo(1.0, 4);
    await vi.waitFor(() => expect(createdSources.length).toBe(2));

    const beforeSfx = createdSources.length;
    engine.onCombatHit({ damageType: 'physical' });
    engine.onCombatHit({ damageType: 'physical' });
    await vi.waitFor(() => expect(createdSources.length).toBe(beforeSfx + 1));

    engine.dispose();
  });

  it('loads dedicated clips only on their attack and cast events and plays the decoded URLs', async () => {
    const { createdSources, fetchMock } = mockWebAudio();
    const engine = new WebAudioEngine();
    const bus = new AudioEventBus();
    bus.setAdapter(engine);
    await engine.unlock();
    expect(fetchMock.mock.calls.map(([url]) => url).some((url) => url.startsWith('/audio/sfx/units/'))).toBe(false);

    bus.emit('onUnitAttack', { unitId: 'S01', attackerInstanceId: 'a' });
    bus.emit('onUnitAttack', { unitId: 'S01', attackerInstanceId: 'b' });
    bus.emit('onUnitAttack', { unitId: 'S29', attackerInstanceId: 'c', range: 4 });
    bus.emit('onSkillCast', { unitId: 's36', casterInstanceId: 'd' });
    await vi.waitFor(() => expect(createdSources.filter((source) => !source.loop)).toHaveLength(3));
    const urls = [
      '/audio/sfx/units/sfx_u_s01_atk.mp3',
      '/audio/sfx/units/sfx_u_s29_atk.mp3',
      '/audio/sfx/units/sfx_u_s36_cast.mp3',
    ];
    expect(fetchMock.mock.calls.map(([url]) => url).filter((url) => url.startsWith('/audio/sfx/units/'))).toEqual(urls);
    expect(createdSources.filter((source) => !source.loop).map((source) => source.buffer)).toEqual(
      urls.map((url) => expect.objectContaining({ url })),
    );
    engine.dispose();
  });

  it('plays exactly one generic voice for invalid IDs, missing clips, and decode failures', async () => {
    const { createdSources, missing, decodeFailures, fetchMock } = mockWebAudio();
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const engine = new WebAudioEngine();
    const missingAttack = '/audio/sfx/units/sfx_u_s35_atk.mp3';
    const corruptCast = '/audio/sfx/units/sfx_u_s12_cast.mp3';
    missing.add(missingAttack);
    decodeFailures.add(corruptCast);
    engine.onUnitAttack({ unitId: 'S35', attackerInstanceId: 'a' });
    engine.onSkillCast({ unitId: 'S12', casterInstanceId: 'b' });
    await vi.waitFor(() => expect(createdSources).toHaveLength(2));
    expect(createdSources.map((source) => source.buffer)).toEqual(expect.arrayContaining([
      expect.objectContaining({ url: SFX_PATHS.hit_phys }),
      expect.objectContaining({ url: SFX_PATHS.skill_cast }),
    ]));
    expect(fetchMock).toHaveBeenCalledWith(missingAttack, { signal: expect.any(AbortSignal) });
    expect(fetchMock).toHaveBeenCalledWith(corruptCast, { signal: expect.any(AbortSignal) });

    clock += 1000;
    engine.onUnitAttack({ unitId: 'S35', attackerInstanceId: 'a' });
    engine.onSkillCast({ unitId: '../S12', casterInstanceId: 'b' });
    await vi.waitFor(() => expect(createdSources).toHaveLength(4));
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual([
      missingAttack,
      corruptCast,
      SFX_PATHS.hit_phys,
      SFX_PATHS.skill_cast,
    ].sort());
    engine.dispose();
  });

  it('starts a warm fallback for a slow cold load and caches the late clip without double playing', async () => {
    const { createdSources, deferred, fetchMock } = mockWebAudio();
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    let release!: () => void;
    const attackUrl = '/audio/sfx/units/sfx_u_s09_atk.mp3';
    deferred.set(attackUrl, new Promise<void>((resolve) => { release = resolve; }));
    const engine = new WebAudioEngine();
    await engine.unlock();
    engine.onUnitAttack({ unitId: 'S09', attackerInstanceId: 'a' });
    await vi.waitFor(() => expect(createdSources.filter((source) => !source.loop)).toHaveLength(1));
    const oneShot = () => createdSources.filter((source) => !source.loop);
    expect(oneShot()[0]?.buffer).toMatchObject({ url: SFX_PATHS.hit_phys });
    release();
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(oneShot()).toHaveLength(1);
    clock += 1000;
    engine.onUnitAttack({ unitId: 'S09', attackerInstanceId: 'a' });
    await vi.waitFor(() => expect(oneShot()).toHaveLength(2));
    expect(oneShot()[1]?.buffer).toMatchObject({ url: attackUrl });
    expect(fetchMock.mock.calls.map(([url]) => url).filter((url) => url === attackUrl)).toHaveLength(1);
    engine.dispose();
  });

  it('bounds concurrent cold unit loads and aborts them on disposal', async () => {
    const { createdSources, deferred, fetchMock } = mockWebAudio();
    const engine = new WebAudioEngine();
    const hold = new Promise<void>(() => {});
    for (let n = 1; n <= 10; n += 1) {
      const id = `s${String(n).padStart(2, '0')}`;
      deferred.set(`/audio/sfx/units/sfx_u_${id}_atk.mp3`, hold);
      engine.onUnitAttack({ unitId: id, attackerInstanceId: `unit-${n}` });
    }
    await vi.waitFor(() => expect(createdSources).toHaveLength(1));
    expect(createdSources[0]?.buffer).toMatchObject({ url: SFX_PATHS.hit_phys });
    const pending = fetchMock.mock.calls.filter(([url]) => url.startsWith('/audio/sfx/units/'));
    expect(pending).toHaveLength(8);
    expect(pending.every(([, init]) => init?.signal && !init.signal.aborted)).toBe(true);
    engine.dispose();
    expect(pending.every(([, init]) => init?.signal?.aborted)).toBe(true);
  });

  it('refreshes touched clips and evicts the least recently used decoded unit clip', async () => {
    const { createdSources, fetchMock } = mockWebAudio();
    let clock = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    const engine = new WebAudioEngine();
    async function attack(n: number) {
      const expected = createdSources.length + 1;
      clock += 250;
      engine.onUnitAttack({ unitId: `S${String(n).padStart(2, '0')}`, attackerInstanceId: `unit-${n}` });
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      expect(createdSources).toHaveLength(expected);
      createdSources.at(-1)?.onended?.();
    }
    for (let n = 1; n <= 24; n += 1) await attack(n);
    await attack(1);
    await attack(25);
    await attack(1);
    await attack(2);
    const calls = fetchMock.mock.calls.map(([url]) => url);
    expect(calls.filter((url) => url.endsWith('s01_atk.mp3'))).toHaveLength(1);
    expect(calls.filter((url) => url.endsWith('s02_atk.mp3'))).toHaveLength(2);
    expect(calls).toHaveLength(26);
    engine.dispose();
  });

  it('resolves balanced early/mid/late BGM ratios across quick (6), standard (8), and deep (12) modes', () => {
    expect([1, 2, 3, 4, 5, 6].map((roundIndex) => resolveAdaptiveBgmTrack({ scene: 'match', durationMode: 'quick', roundIndex, totalRounds: 6 }))).toEqual([
      'early', 'early', 'mid', 'mid', 'late', 'late',
    ]);
    expect([1, 2, 3, 4, 5, 6, 7, 8].map((roundIndex) => resolveAdaptiveBgmTrack({ scene: 'match', durationMode: 'standard', roundIndex, totalRounds: 8 }))).toEqual([
      'early', 'early', 'early', 'mid', 'mid', 'mid', 'late', 'late',
    ]);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((roundIndex) => resolveAdaptiveBgmTrack({ scene: 'match', durationMode: 'deep', roundIndex, totalRounds: 12 }))).toEqual([
      'early', 'early', 'early', 'early', 'mid', 'mid', 'mid', 'mid', 'late', 'late', 'late', 'late',
    ]);
    expect(resolveAdaptiveBgmTrack({ scene: 'match', durationMode: 'deep', roundIndex: 2, totalRounds: 12, isOvertime: true })).toBe('overtime');
  });
});
