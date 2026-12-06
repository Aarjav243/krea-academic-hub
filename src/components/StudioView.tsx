"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, EmptyState, Heading, Pill, SimpleSelect, Text, TextInput, useToast } from "./ui";
import { saveStudioAction } from "@/actions/studio";
import { addUploads } from "@/lib/upload-client";
import { fmtDateTime } from "@/lib/format";
import type { loadStudio } from "@/data/studio";

type Step = "idle" | "recording" | "recorded";

// 5.5: record the camera or the screen in the browser (MediaRecorder), then give it a title and save it. ponytail: no trimming or captions.
export function StudioView({ data }: { data: Awaited<ReturnType<typeof loadStudio>> }) {
  const router = useRouter();
  const toast = useToast();
  const [source, setSource] = useState("camera");
  const [step, setStep] = useState<Step>("idle");
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  const live = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const blob = useRef<Blob | null>(null);

  const release = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  useEffect(() => release, []);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]); // frees the old recording when it is replaced, discarded or the page closes
  useEffect(() => { if (step === "recording" && live.current) live.current.srcObject = stream.current; }, [step]);

  const start = async () => {
    setError("");
    try {
      stream.current = source === "screen"
        ? await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
        : await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch {
      return setError("Could not start. Allow the camera, microphone or screen when the browser asks.");
    }
    chunks.current = [];
    const r = new MediaRecorder(stream.current);
    r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
    r.onstop = () => {
      blob.current = new Blob(chunks.current, { type: r.mimeType || "video/webm" });
      setPreview(URL.createObjectURL(blob.current));
      release();
      setStep("recorded");
    };
    recorder.current = r;
    r.start();
    setStep("recording");
  };
  const stop = () => recorder.current?.stop();
  const discard = () => { blob.current = null; setPreview(""); setTitle(""); setStep("idle"); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blob.current) return;
    const fd = new FormData();
    fd.set("title", title);
    setBusy(true);
    let r: { error?: string };
    try {
      const s = await addUploads(fd, [new File([blob.current], "recording.webm")]); // the server works out the type from the name
      r = s.error ? s : await saveStudioAction(data.sectionId, fd);
    }
    catch { r = { error: "Could not save the recording. Try again." }; }
    finally { setBusy(false); }
    if (r.error) return setError(r.error);
    setError(""); discard();
    toast("Recording saved.", "success");
    router.refresh();
  };

  return (
    <>
      <Heading level="h1" margin="0 0 small">Studio</Heading>
      <Text as="p" color="secondary">Record your camera or your screen, then save the video. A recording a teacher makes is shared with the course; a student&apos;s recording stays private.</Text>
      {data.canUse ? (
        <section aria-label="Record" style={{ maxWidth: 560, margin: "16px 0 24px" }}>
          {step === "idle" && (
            <div style={{ display: "flex", gap: 12, alignItems: "flex-end" }}>
              <SimpleSelect renderLabel="What to record" value={source} onChange={(_e, d) => setSource(String(d.value))}>
                <SimpleSelect.Option id="camera" value="camera">Webcam</SimpleSelect.Option>
                <SimpleSelect.Option id="screen" value="screen">Screen</SimpleSelect.Option>
              </SimpleSelect>
              <Button color="primary" onClick={start}>Start recording</Button>
            </div>
          )}
          {step === "recording" && (
            <>
              <video ref={live} autoPlay muted playsInline aria-label="Live preview" style={{ width: "100%", background: "#273540", borderRadius: 4 }} />
              <div style={{ marginTop: 8 }}><Pill color="danger">Recording</Pill> <Button onClick={stop}>Stop recording</Button></div>
            </>
          )}
          {step === "recorded" && (
            <form onSubmit={save} aria-label="Save recording">
              <video src={preview} controls aria-label="Your new recording" style={{ width: "100%", borderRadius: 4 }} />
              <div style={{ marginTop: 8 }}><TextInput renderLabel="Recording title" value={title} onChange={(_e, v) => setTitle(v)} /></div>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <Button onClick={discard}>Discard</Button>
                <Button type="submit" color="primary" interaction={busy ? "disabled" : "enabled"}>Save recording</Button>
              </div>
            </form>
          )}
          {error && <Text color="danger" as="p" role="alert">{error}</Text>}
        </section>
      ) : (
        <Alert variant="info" margin="medium 0">Recording is for the people in the course. You can look at this page, but not record here.</Alert>
      )}
      <Heading level="h2" margin="0 0 small">My recordings</Heading>
      {data.items.length ? (
        <ul aria-label="My recordings" style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 16, maxWidth: 560 }}>
          {data.items.map((m) => (
            <li key={m.id} style={{ border: "1px solid var(--border)", borderRadius: 4, padding: 12 }}>
              <Text weight="bold">{m.title}</Text> {m.shared && <Pill color="info">Shared with the course</Pill>}
              <div><Text size="small" color="secondary">{fmtDateTime(m.createdAt)}</Text></div>
              <video src={`/files/${m.fileId}`} controls preload="metadata" aria-label={`Play ${m.title}`} style={{ width: "100%", marginTop: 8, borderRadius: 4 }} />
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No recordings yet" message="Start a recording above." />}
    </>
  );
}
