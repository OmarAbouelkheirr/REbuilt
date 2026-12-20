import { expect, test } from '@playwright/test';

async function startNewGameWithAssistant(page: import('@playwright/test').Page, wsUrl: string) {
  await page.goto(`/game.html?assistantWs=${encodeURIComponent(wsUrl)}`);
  await expect(page.locator('canvas')).toBeVisible({ timeout: 15_000 });
  await page.getByRole('button', { name: /New game/i }).click();

  await expect(page.getByTestId('opening-film')).toBeVisible({ timeout: 60_000 });
  await page.keyboard.down('Space');
  await page.waitForTimeout(1_100);
  await page.keyboard.up('Space');
  await expect(page.getByTestId('opening-film')).toHaveCount(0, { timeout: 5_000 });

  const onboarding = page.getByTestId('onboarding-modal');
  if (
    await onboarding
      .waitFor({ state: 'visible', timeout: 8_000 })
      .then(() => true)
      .catch(() => false)
  ) {
    await page.getByTestId('onboarding-skip-all').click();
    await expect(onboarding).toHaveCount(0, { timeout: 5_000 });
  }

  const briefCard = page.locator('.brief-card');
  if (
    await briefCard
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false)
  ) {
    await briefCard.locator('button').last().click();
    await expect(briefCard).toHaveCount(0, { timeout: 5_000 });
  }
}

test.describe('Hands-free HUB Voice Mode E2E (mocked mic + Live + assistant)', () => {
  test.use({ viewport: { width: 960, height: 640 } });
  test.setTimeout(240_000);

  test('starts with chat closed, runs two turns, interrupts speaking, shows history, and releases mic on Stop', async ({
    page,
  }) => {
    const wsUrl = 'ws://127.0.0.1:18791/ws';

    // Mock /api/live-token cleanly (no real credentials or external calls).
    await page.route('**/api/live-token', async (route) => {
      if (route.request().method() === 'OPTIONS') {
        await route.fulfill({
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-headers': 'content-type',
            'access-control-allow-methods': 'POST, OPTIONS',
          },
        });
        return;
      }
      const body = route.request().postDataJSON() as { purpose?: string } | null;
      const purpose = body?.purpose ?? 'listen';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          token: `fake-${purpose}-token`,
          model: purpose === 'speak' ? 'fake-tts' : 'fake-stt',
          url: `ws://127.0.0.1:18791/live/${purpose}`,
          attempt: 0,
          more: false,
        }),
      });
    });

    // Install deterministic fake getUserMedia + AudioWorklet + WebSocket for assistant & Live endpoints.
    await page.addInitScript(() => {
      const state = {
        trackStops: 0,
        userMessages: [] as string[],
        cancels: 0,
        level: 0.04,
        transcriptQueue: ['First voice question', 'Second interrupted question'],
        speakChunksSent: 0,
      };
      (window as unknown as { __hfTest: typeof state }).__hfTest = state;

      // Fake AudioContext & AudioWorklet driving synthetic PCM levels every ~100ms
      class FakeAudioWorkletNode {
        port: { onmessage: ((ev: { data: Float32Array }) => void) | null; close: () => void };
        private timer: number;
        constructor() {
          this.port = {
            onmessage: null,
            close: () => {
              window.clearInterval(this.timer);
            },
          };
          this.timer = window.setInterval(() => {
            const arr = new Float32Array(1600);
            const amp = Math.min(0.95, Math.max(0.001, Math.pow(10, (state.level - 1) * 3)));
            for (let i = 0; i < arr.length; i++) arr[i] = amp * Math.sin(2 * Math.PI * 200 * i / 16000);
            this.port.onmessage?.({ data: arr });
          }, 100);
        }
        connect() {}
        disconnect() {
          window.clearInterval(this.timer);
        }
      }

      class FakeAudioContext {
        sampleRate = 16000;
        currentTime = 0;
        state = 'running';
        destination = {};
        audioWorklet = { addModule: async () => undefined };
        createMediaStreamSource() {
          return { connect<T>(d: T) { return d; }, disconnect() {} };
        }
        createGain() {
          return {
            gain: {
              value: 1,
              setTargetAtTime() {},
              setValueAtTime() {},
              linearRampToValueAtTime() {},
              exponentialRampToValueAtTime() {},
            },
            connect<T>(d: T) { return d; },
            disconnect() {},
          };
        }
        createBiquadFilter() {
          return {
            type: 'bandpass',
            frequency: { value: 1000, setValueAtTime() {} },
            Q: { value: 1 },
            connect<T>(d: T) { return d; },
            disconnect() {},
          };
        }
        createOscillator() {
          return {
            type: 'sine',
            frequency: {
              value: 440,
              setValueAtTime() {},
              linearRampToValueAtTime() {},
              exponentialRampToValueAtTime() {},
            },
            connect<T>(d: T) { return d; },
            disconnect() {},
            start() {},
            stop() {},
          };
        }
        createBuffer(_ch: number, len: number, sr: number) {
          return {
            duration: len / sr,
            getChannelData: () => new Float32Array(len),
          };
        }
        createBufferSource() {
          return {
            buffer: null,
            loop: false,
            onended: null as (() => void) | null,
            connect<T>(d: T) { return d; },
            disconnect() {},
            start() {},
            stop() {
              this.onended?.();
            },
          };
        }
        resume() {
          return Promise.resolve();
        }
        close() {
          return Promise.resolve();
        }
      }

      window.AudioContext = FakeAudioContext as unknown as typeof AudioContext;
      (window as unknown as { AudioWorkletNode: unknown }).AudioWorkletNode = FakeAudioWorkletNode;

      // Fake microphone stream
      const fakeDevices = {
        getUserMedia: async () => ({
          getTracks: () => [
            {
              stop() {
                state.trackStops += 1;
              },
              addEventListener() {},
              removeEventListener() {},
            },
          ],
        }),
        enumerateDevices: async () => [],
        addEventListener() {},
        removeEventListener() {},
      };
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: fakeDevices,
      });

      // Mock WebSocket for both assistant WS and Gemini Live WS, forwarding others (e.g. Vite HMR).
      const OrigWS = window.WebSocket;
      class MockWS {
        static OPEN = 1;
        static CONNECTING = 0;
        static CLOSED = 3;
        readyState = 0;
        onopen: ((ev: unknown) => void) | null = null;
        onmessage: ((ev: { data: string }) => void) | null = null;
        onclose: ((ev: { code: number; reason: string }) => void) | null = null;
        onerror: ((ev: unknown) => void) | null = null;
        url: string;
        constructor(url: string | URL, protocols?: string | string[]) {
          const urlStr = String(url);
          if (!urlStr.includes('127.0.0.1:18791')) {
            return new OrigWS(url, protocols) as unknown as MockWS;
          }
          this.url = urlStr;
          window.setTimeout(() => {
            this.readyState = 1;
            this.onopen?.({});
          }, 10);
        }
        send(raw: string) {
          const msg = JSON.parse(raw) as Record<string, unknown>;
          if (this.url.includes('/live/listen')) {
            if (msg.setup) {
              window.setTimeout(() => {
                this.onmessage?.({ data: JSON.stringify({ setupComplete: {} }) });
              }, 10);
            } else if ((msg.realtimeInput as { audio?: object } | undefined)?.audio) {
              this.onmessage?.({ data: JSON.stringify({
                serverContent: { interimInputTranscription: { text: state.transcriptQueue[0] } },
              }) });
            } else if ((msg.realtimeInput as { audioStreamEnd?: boolean } | undefined)?.audioStreamEnd) {
              const text = state.transcriptQueue.shift() ?? '';
              window.setTimeout(() => {
                this.onmessage?.({
                  data: JSON.stringify({ serverContent: { inputTranscription: { text } } }),
                });
                this.onmessage?.({
                  data: JSON.stringify({ serverContent: { turnComplete: true } }),
                });
              }, 20);
            }
            return;
          }
          if (this.url.includes('/live/speak')) {
            if (msg.setup) {
              window.setTimeout(() => {
                this.onmessage?.({ data: JSON.stringify({ setupComplete: {} }) });
              }, 10);
            } else if (msg.clientContent) {
              // Emit ~2.5s of fake silent 24kHz PCM so HUB stays in 'speaking' long enough to barge in
              const chunk = new Int16Array(60000);
              const bytes = new Uint8Array(chunk.buffer);
              let bin = '';
              for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
              const b64 = btoa(bin);
              state.speakChunksSent += 1;
              window.setTimeout(() => {
                this.onmessage?.({
                  data: JSON.stringify({
                    serverContent: {
                      modelTurn: { parts: [{ inlineData: { data: b64, mimeType: 'audio/pcm' } }] },
                      turnComplete: true,
                    },
                  }),
                });
              }, 20);
            }
            return;
          }
          // Assistant WebSocket
          if (msg.type === 'user_message') {
            state.userMessages.push(String(msg.text ?? ''));
            const reply = `Reply to: ${String(msg.text ?? '')}`;
            window.setTimeout(() => {
              this.onmessage?.({ data: JSON.stringify({ type: 'assistant_delta', text: reply }) });
              this.onmessage?.({ data: JSON.stringify({ type: 'assistant_done', help_rung: 1 }) });
            }, 30);
          } else if (msg.type === 'cancel') {
            state.cancels += 1;
          }
        }
        close() {
          this.readyState = 3;
          this.onclose?.({ code: 1000, reason: '' });
        }
      }
      window.WebSocket = MockWS as unknown as typeof WebSocket;
    });

    await startNewGameWithAssistant(page, wsUrl);

    // Chat drawer is closed; voice button is visible next to Ask HUB.
    await expect(page.getByTestId('assistant-panel')).toHaveCount(0);
    const voiceBtn = page.getByTestId('hub-voice-toggle');
    await expect(voiceBtn).toBeVisible({ timeout: 10_000 });
    await expect(voiceBtn).toBeEnabled({ timeout: 10_000 });

    // Start hands-free voice mode with chat still closed.
    await voiceBtn.click();
    await expect(page.getByTestId('hub-voice-active')).toBeVisible({ timeout: 5_000 });
    await expect(page.getByTestId('assistant-panel')).toHaveCount(0);

    // Turn 1: simulate speech (wait for "Hearing you…") then silence
    await page.evaluate(() => {
      (window as unknown as { __hfTest: { level: number } }).__hfTest.level = 0.7;
    });
    await expect(page.getByTestId('hub-voice-active')).toContainText(/Hearing you/i, { timeout: 5_000 });
    await page.evaluate(() => {
      (window as unknown as { __hfTest: { level: number } }).__hfTest.level = 0.04;
    });

    // Wait for turn 1 to send and HUB to speak
    await expect
      .poll(async () => page.evaluate(() => (window as unknown as { __hfTest: { userMessages: string[] } }).__hfTest.userMessages.length), {
        timeout: 10_000,
      })
      .toBe(1);

    // Turn 2: wait for playback, not just submission of the first question.
    await expect(page.getByTestId('hub-voice-active')).toContainText(/Speaking/i, { timeout: 15_000 });
    await page.evaluate(() => {
      (window as unknown as { __hfTest: { level: number } }).__hfTest.level = 0.78;
    });
    await expect(page.getByTestId('hub-voice-active')).toContainText(/Hearing you/i, { timeout: 15_000 });
    await page.evaluate(() => {
      (window as unknown as { __hfTest: { level: number } }).__hfTest.level = 0.04;
    });

    await expect
      .poll(async () => page.evaluate(() => (window as unknown as { __hfTest: { userMessages: string[] } }).__hfTest.userMessages.length), {
        timeout: 10_000,
      })
      .toBe(2);

    // Open chat panel and verify both spoken turns and HUB replies are in history.
    await page.getByTestId('assistant-toggle').click();
    await expect(page.getByTestId('assistant-panel')).toBeVisible();
    const messages = page.getByTestId('assistant-messages');
    await expect(messages).toContainText('First voice question');
    await expect(messages).toContainText('Second interrupted question');
    await expect(messages).toContainText('Reply to: First voice question');
    await expect(messages).toContainText('Reply to: Second interrupted question');

    // Manual Talk button must be disabled while hands-free is active.
    await expect(page.getByTestId('assistant-mic')).toBeDisabled();

    // Stop releases the mic track immediately.
    await page.getByTestId('hub-voice-stop').click();
    await expect(page.getByTestId('hub-voice-active')).toHaveCount(0);
    const stops = await page.evaluate(() => (window as unknown as { __hfTest: { trackStops: number } }).__hfTest.trackStops);
    expect(stops).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('hub-voice-toggle')).toBeVisible();
  });

  test('disables hands-free voice button when assistant is offline', async ({ page }) => {
    await startNewGameWithAssistant(page, 'ws://127.0.0.1:18799/ws');
    const voiceBtn = page.getByTestId('hub-voice-toggle');
    await expect(voiceBtn).toBeVisible({ timeout: 10_000 });
    await expect(voiceBtn).toBeDisabled();
  });
});
