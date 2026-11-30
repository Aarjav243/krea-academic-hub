import { Node } from "@tiptap/core";

// A video player for a Studio recording: <video controls src="/files/N">. cleanHtml keeps it only for /files/N sources.
export const Video = Node.create({
  name: "video",
  group: "block",
  atom: true,
  addAttributes() {
    return { src: { default: null } };
  },
  parseHTML() {
    return [{ tag: "video[src]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["video", { ...HTMLAttributes, controls: "true", style: "max-width: 100%" }];
  },
  addCommands() {
    return {
      setVideo: (src: string) => ({ commands }) => commands.insertContent({ type: this.name, attrs: { src } }),
    };
  },
});

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    video: { setVideo: (src: string) => ReturnType };
  }
}
