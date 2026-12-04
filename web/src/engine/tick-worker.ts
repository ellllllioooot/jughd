/// <reference lib="webworker" />
// Frame clock: hidden tabs clamp page timers to about once a second (measured: 2 fps after
// a tab switch), worker timers keep running. Posts back after the requested delay in ms.
self.onmessage = (e: MessageEvent<number>) => setTimeout(() => self.postMessage(0), e.data);
