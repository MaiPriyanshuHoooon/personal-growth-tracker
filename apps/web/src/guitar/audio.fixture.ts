import { vi } from "vitest";

type Scheduled = { frequency: number; start: number; stop: number };

export const installAudio = ({ deny = false, sampleRate = 48000 } = {}) => {
  const signal = { hz: null as number | null };
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] };
  const getUserMedia = vi.fn(() =>
    deny ? Promise.reject(new DOMException("Permission denied", "NotAllowedError")) : Promise.resolve(stream),
  );
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });

  const contexts: FakeAudioContext[] = [];
  const clicks: Scheduled[] = [];
  const envelope = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };

  class FakeAudioContext {
    sampleRate = sampleRate;
    currentTime = 0;
    destination = {};
    close = vi.fn(() => Promise.resolve());
    constructor() {
      contexts.push(this);
    }
    createMediaStreamSource() {
      return { connect: vi.fn(), disconnect: vi.fn() };
    }
    createAnalyser() {
      return {
        fftSize: 2048,
        getFloatTimeDomainData: (buffer: Float32Array) => {
          for (let i = 0; i < buffer.length; i++) {
            buffer[i] = signal.hz === null ? 0 : 0.5 * Math.sin((2 * Math.PI * signal.hz * i) / sampleRate);
          }
        },
      };
    }
    createGain() {
      return { gain: envelope, connect: (node: unknown) => node };
    }
    createOscillator() {
      const click = { frequency: 0, start: -1, stop: -1 };
      clicks.push(click);
      return {
        frequency: {
          get value() {
            return click.frequency;
          },
          set value(hz: number) {
            click.frequency = hz;
          },
        },
        connect: (node: unknown) => node,
        start: (time: number) => {
          click.start = time;
        },
        stop: (time: number) => {
          click.stop = time;
        },
      };
    }
  }
  vi.stubGlobal("AudioContext", FakeAudioContext);

  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 1;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));

  return {
    getUserMedia,
    track,
    contexts,
    clicks,
    envelope,
    setSignal: (hz: number | null) => {
      signal.hz = hz;
    },
    runFrame: () => {
      const pending = [...frames.values()];
      frames.clear();
      pending.forEach((callback) => callback(0));
    },
    pendingFrames: () => frames.size,
  };
};

export const removeMediaDevices = () => {
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: undefined });
};
