import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Push-to-talk recorder. Records with MediaRecorder, then sends the clip to the
 * main process for transcription. `onText` receives the transcript.
 */
export function useVoice(onText: (text: string) => void, onError: (message: string) => void, microphoneId?: string) {
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const onTextRef = useRef(onText);
  const onErrorRef = useRef(onError);
  onTextRef.current = onText;
  onErrorRef.current = onError;

  const stop = useCallback(() => {
    recorder.current?.stop();
  }, []);

  const start = useCallback(async () => {
    if (recorder.current) return;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: microphoneId ? { deviceId: { ideal: microphoneId } } : true });
    } catch {
      // The chosen device may have been unplugged; fall back to the system default before giving up.
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {
        onErrorRef.current('Microphone access was denied.');
        return;
      }
    }
    const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
    const instance = new MediaRecorder(stream, { mimeType });
    chunks.current = [];
    instance.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.current.push(event.data);
    };
    instance.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      recorder.current = null;
      setRecording(false);
      const blob = new Blob(chunks.current, { type: mimeType });
      if (blob.size === 0) return;
      setBusy(true);
      try {
        const text = await window.agent.transcribe(await blob.arrayBuffer(), mimeType);
        if (text.trim()) onTextRef.current(text.trim());
      } catch (error) {
        onErrorRef.current(error instanceof Error ? error.message : 'Transcription failed.');
      } finally {
        setBusy(false);
      }
    };
    recorder.current = instance;
    instance.start();
    setRecording(true);
  }, [microphoneId]);

  const toggle = useCallback(() => {
    if (recorder.current) stop();
    else void start();
  }, [start, stop]);

  useEffect(() => {
    return window.agent.onVoiceToggle(toggle);
  }, [toggle]);

  return { recording, busy, toggle };
}
